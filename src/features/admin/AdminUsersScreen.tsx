"use client";

import { useState, type FormEvent } from "react";
import { AdminPagination, Badge, Card, NoData, PageHeading, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { EmailInput } from "@/components/ui/EmailInput";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import { formatDateTimeVN } from "@/lib/date-time";
import { resolveImageUrl } from "@/lib/presentation";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatReputationNote, REPUTATION_CHANGE_REASON, roleLabel, statusLabel, TRUST_LEVEL } from "@/lib/status-labels";
import { adminUsersService, type AdminUserReputationLog } from "./services/admin-users.service";
import { AdminRolesScreen } from "./AdminRolesScreen";
import {
  userId,
  userName,
  maskIdentifyNumber,
  userStatusLabel,
  userStatusTone,
  getPrimaryRole,
  canonicalRoleCode,
  roleTone,
  extractAdminError,
  SELLER_POLICY_CLAUSES,
  ACCOUNT_BAN_POLICY_CLAUSES,
} from "./services/admin-helpers";
import "./admin-core.css";

type Action = "ban" | "unban" | "delete" | "editProfile" | "reputation" | "roles" | "suspendShop" | "reactivateShop";

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sellerShopStatusTone(status?: string | null): "amber" | "green" | "sky" | "slate" {
  if (!status) return "slate";
  const s = status.toUpperCase();
  if (s === "SUSPENDED") return "amber";
  if (s === "PENDING") return "sky";
  if (s === "REJECTED") return "slate";
  if (s === "APPROVED") return "green";
  return "slate";
}

function sellerShopStatusLabel(status?: string | null): string {
  if (!status) return "Chưa có hồ sơ Shop";
  const s = status.toUpperCase();
  if (s === "SUSPENDED") return "Tạm đình chỉ (Shop)";
  if (s === "PENDING") return "Chờ duyệt KYC (Shop)";
  if (s === "REJECTED") return "Bị từ chối KYC (Shop)";
  if (s === "APPROVED") return "Đang hoạt động (Shop)";
  return status;
}

function userInitials(name: string, email?: string | null): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  const source = parts[0] || email?.trim() || "U";
  return source.slice(0, 2).toUpperCase();
}

function AdminUserAvatar({
  avatarUrl,
  name,
  email,
  size = "sm",
}: {
  avatarUrl?: string | null;
  name: string;
  email?: string | null;
  size?: "sm" | "lg";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeUrl = resolveImageUrl(avatarUrl ?? null);
  const showImage = Boolean(safeUrl && failedUrl !== safeUrl);

  return (
    <span
      className={size === "lg" ? "admin-user-avatar admin-user-avatar-lg" : "admin-user-avatar"}
      aria-hidden={!showImage}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- External/CDN user avatar URLs are sanitized via resolveImageUrl with onError fallback.
        <img
          src={safeUrl!}
          alt={`Ảnh đại diện của ${name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(safeUrl)}
        />
      ) : (
        userInitials(name, email)
      )}
    </span>
  );
}

export function AdminUsersScreen() {
  const [activeTab, setActiveTab] = useState<"users" | "roles">(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      if (p.get("tab") === "roles") return "roles";
    }
    return "users";
  });
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [userIdInput, setUserIdInput] = useState("");
  const [userIdFilter, setUserIdFilter] = useState("");
  const [filterError, setFilterError] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [banPolicyClauseCode, setBanPolicyClauseCode] = useState("");
  const [banEvidenceUrls, setBanEvidenceUrls] = useState("");
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendDurationDays, setSuspendDurationDays] = useState("7");
  const [suspendPolicyClauseCode, setSuspendPolicyClauseCode] = useState("");
  const [suspendCustomClause, setSuspendCustomClause] = useState(false);
  const [suspendEvidenceUrls, setSuspendEvidenceUrls] = useState("");
  const [banCustomClause, setBanCustomClause] = useState(false);
  const [reactivateReason, setReactivateReason] = useState("");
  const [showFullCccd, setShowFullCccd] = useState(false);
  const [showReputationHistory, setShowReputationHistory] = useState(false);
  const [reputationLogs, setReputationLogs] = useState<AdminUserReputationLog[]>([]);
  const [reputationLoading, setReputationLoading] = useState(false);

  // Edit profile form state
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    phoneNumber: "",
    status: "Active",
    reason: "",
  });

  // Reputation adjustment form state
  const [repForm, setRepForm] = useState({
    targetRole: "Buyer" as "Buyer" | "Seller",
    scoreDelta: "5",
    reason: "",
  });
  const [roleForm, setRoleForm] = useState({ roleCode: "Buyer", reason: "" });

  // Create internal user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    username: "",
    phoneNumber: "",
    roleCode: "SupportStaff",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [saved, setSaved] = useState("");
  const [copiedTrace, setCopiedTrace] = useState(false);

  const query = { page, limit: pageSize, keyword: search, userId: userIdFilter, role, status };
  const users = useApiResource(
    `admin-users:${page}:${pageSize}:${search}:${userIdFilter}:${role}:${status}`,
    (signal) => adminUsersService.list(query, signal),
    { keepPreviousData: true },
  );
  const detail = useApiResource(selected ? `admin-user:${selected}` : null, (signal) =>
    adminUsersService.detail(selected, signal),
  );
  const records = users.data?.items ?? [];
  const currentStatus = (detail.data?.status ?? "").toUpperCase();

  function handleError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError) {
      setError({ message: cause.message, traceId: cause.traceId });
    } else {
      setError(extractAdminError(cause, fallback));
    }
  }

  async function copyTraceId(traceId: string) {
    try {
      await navigator.clipboard.writeText(traceId);
      setCopiedTrace(true);
      setTimeout(() => setCopiedTrace(false), 1800);
    } catch {
      // Ignore
    }
  }

  function resetActionState() {
    setAction(null);
    setReason("");
    setBanPolicyClauseCode("");
    setBanCustomClause(false);
    setBanEvidenceUrls("");
    setSuspendReason("");
    setSuspendDurationDays("7");
    setSuspendPolicyClauseCode("");
    setSuspendCustomClause(false);
    setSuspendEvidenceUrls("");
    setReactivateReason("");
    setError(null);
  }

  function select(id: string) {
    setSelected(id);
    resetActionState();
    setShowFullCccd(false);
    setShowReputationHistory(false);
    setReputationLogs([]);
    setSaved("");
  }

  function close() {
    setSelected("");
    resetActionState();
    setShowFullCccd(false);
    setShowReputationHistory(false);
    setReputationLogs([]);
    setSaved("");
  }

  function toggleReputationHistory() {
    if (showReputationHistory) {
      setShowReputationHistory(false);
    } else {
      setShowReputationHistory(true);
      setAction(null);
      if (selected) {
        setReputationLoading(true);
        adminUsersService
          .getReputationHistory(selected)
          .then((logs) => setReputationLogs(logs))
          .catch(() => setReputationLogs([]))
          .finally(() => setReputationLoading(false));
      }
    }
  }

  function openEditProfileAction() {
    if (!detail.data) return;
    setAction("editProfile");
    setProfileForm({
      firstName: detail.data.firstName ?? "",
      lastName: detail.data.lastName ?? "",
      phoneNumber: detail.data.phoneNumber ?? "",
      status: detail.data.status ?? "Active",
      reason: "Cập nhật thông tin hồ sơ từ cổng Admin",
    });
    setError(null);
    setSaved("");
  }

  function openReputationAction() {
    setAction("reputation");
    setRepForm({
      targetRole: "Buyer",
      scoreDelta: "5",
      reason: "",
    });
    setError(null);
    setSaved("");
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUserId = userIdInput.trim();
    if (trimmedUserId && !GUID_REGEX.test(trimmedUserId)) {
      setFilterError("User ID phải là định dạng UUID hợp lệ (ví dụ: 12345678-1234-1234-1234-123456789abc).");
      return;
    }
    setFilterError("");
    setPage(1);
    setSearch(keyword.trim());
    setUserIdFilter(trimmedUserId);
  }

  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !action) return;

    setBusy(true);
    setError(null);
    setSaved("");
    try {
      if (action === "ban") {
        if (!reason.trim()) return;
        const evidenceList = banEvidenceUrls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);
        await adminUsersService.ban(selected, {
          reason: reason.trim(),
          policyClauseCode: banPolicyClauseCode.trim() || undefined,
          evidenceUrls: evidenceList.length > 0 ? evidenceList : undefined,
        });
        setSaved("Đã khóa tài khoản bằng Ban.");
      } else if (action === "suspendShop") {
        if (!suspendReason.trim()) {
          setError({ message: "Vui lòng nhập lý do đình chỉ gian hàng." });
          setBusy(false);
          return;
        }
        const duration = suspendDurationDays ? parseInt(suspendDurationDays, 10) : undefined;
        const evidenceList = suspendEvidenceUrls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);
        await adminUsersService.suspendSeller(selected, {
          reason: suspendReason.trim(),
          durationDays: duration && duration > 0 ? duration : undefined,
          policyClauseCode: suspendPolicyClauseCode.trim() || undefined,
          evidenceUrls: evidenceList.length > 0 ? evidenceList : undefined,
        });
        setSaved("Đã đình chỉ hoạt động gian hàng thành công.");
      } else if (action === "reactivateShop") {
        await adminUsersService.reactivateSeller(selected, {
          reason: reactivateReason.trim() || undefined,
        });
        setSaved("Đã mở lại hoạt động gian hàng thành công.");
      } else if (action === "unban") {
        if (!reason.trim()) return;
        await adminUsersService.unban(selected, reason.trim());
        setSaved("Đã mở khóa tài khoản.");
      } else if (action === "delete") {
        if (!reason.trim()) return;
        await adminUsersService.remove(selected, reason.trim());
        setSaved("Đã xóa mềm tài khoản.");
      } else if (action === "editProfile") {
        if (!profileForm.firstName.trim() || !profileForm.lastName.trim() || !profileForm.reason.trim()) {
          setError({ message: "Vui lòng nhập đầy đủ Họ, Tên và Lý do cập nhật." });
          setBusy(false);
          return;
        }
        await adminUsersService.updateProfile(selected, profileForm);
        setSaved("Đã cập nhật thông tin hồ sơ tài khoản.");
      } else if (action === "reputation") {
        const delta = Number(repForm.scoreDelta);
        const isSellerAccount = detail.data?.isSeller || (detail.data?.roles ?? []).some((r: string) => r.toLowerCase() === "seller");
        if (repForm.targetRole === "Seller" && !isSellerAccount) {
          setError({ message: "Tài khoản này chỉ có vai trò Buyer, không thể điều chỉnh điểm uy tín Seller." });
          setBusy(false);
          return;
        }
        if (!Number.isInteger(delta) || delta === 0 || delta < -50 || delta > 50) {
          setError({ message: "Mức điểm điều chỉnh (ScoreDelta) phải là số nguyên từ -50 đến +50 (khác 0)." });
          setBusy(false);
          return;
        }
        if (repForm.reason.trim().length < 10 || repForm.reason.trim().length > 500) {
          setError({ message: "Lý do điều chỉnh điểm uy tín phải từ 10 đến 500 ký tự." });
          setBusy(false);
          return;
        }
        await adminUsersService.adjustReputation(selected, {
          targetRole: repForm.targetRole,
          scoreDelta: delta,
          reason: repForm.reason.trim(),
        });
        setSaved(`Đã điều chỉnh điểm uy tín (${delta > 0 ? `+${delta}` : delta}) thành công.`);
        if (showReputationHistory) {
          adminUsersService.getReputationHistory(selected).then((logs) => setReputationLogs(logs)).catch(() => {});
        } else {
          setReputationLogs([]);
        }
      } else if (action === "roles") {
        const currentRole = canonicalRoleCode(getPrimaryRole(detail.data!));
        if (roleForm.roleCode === "Seller" && currentRole !== "Seller") {
          setError({ message: "Không thể gán trực tiếp vai trò Seller. Tài khoản phải được duyệt hồ sơ người bán." });
          return;
        }
        if (!roleForm.reason.trim()) {
          setError({ message: "Vui lòng nhập lý do thay đổi vai trò." });
          return;
        }
        await adminUsersService.updateRoles(selected, [roleForm.roleCode], roleForm.reason.trim());
        setSaved("Đã cập nhật vai trò chính của tài khoản.");
      }

      if (action === "delete") {
        setTimeout(() => close(), 1200);
      } else {
        detail.reload();
      }
      users.reload();
      resetActionState();
    } catch (cause) {
      handleError(cause, "Không thể cập nhật tài khoản.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createForm.password.length < 8 || createForm.password.length > 72) {
      setError({ message: "Mật khẩu khởi tạo phải từ 8 đến 72 ký tự." });
      return;
    }

    setBusy(true);
    setError(null);
    setSaved("");
    try {
      await adminUsersService.create({
        email: createForm.email,
        password: createForm.password,
        firstName: createForm.firstName,
        lastName: createForm.lastName,
        username: createForm.username || undefined,
        phoneNumber: createForm.phoneNumber || undefined,
        roleCodes: [createForm.roleCode],
      });
      setSaved(`Đã khởi tạo tài khoản "${createForm.email}" với vai trò ${createForm.roleCode}.`);
      setCreateOpen(false);
      setCreateForm({
        email: "",
        password: "",
        firstName: "",
        lastName: "",
        username: "",
        phoneNumber: "",
        roleCode: "SupportStaff",
      });
      users.reload();
    } catch (cause) {
      handleError(cause, "Không thể tạo tài khoản mới.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        overline="Quản trị người dùng & phân quyền"
        title="Người dùng & Phân quyền"
        description="Tra cứu hồ sơ tài khoản toàn sàn, bổ nhiệm vai trò nhân sự và quản lý quyền hạn hệ thống."
        action={
          <div className="admin-core-actions">
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={users.loading}
              onClick={users.reload}
            >
              {users.loading ? "Đang làm mới…" : "Làm mới dữ liệu"}
            </button>
            {activeTab === "users" && (
              <button
                type="button"
                className="button button-primary button-small"
                onClick={() => {
                  setError(null);
                  setSaved("");
                  setCreateOpen(true);
                }}
              >
                + Thêm tài khoản
              </button>
            )}
          </div>
        }
      />

      <FluidChoiceBar ariaLabel="Phân hệ người dùng và phân quyền" options={[{ value: "users", label: "Danh sách tài khoản" }, { value: "roles", label: "Vai trò & Bổ nhiệm" }]} value={activeTab} onChange={setActiveTab} />

      {activeTab === "roles" ? (
        <AdminRolesScreen embedded />
      ) : (
        <>
          {saved && !selected && (
            <Notice tone="success" role="status">
              {saved}
            </Notice>
          )}

      <SectionHeading title="Danh sách tài khoản" />
      <Card>
        <form
          className="admin-core-filters"
          onSubmit={applySearch}
        >
          <label className="field-wrap admin-core-grow">
            <span>Tìm tên hoặc email</span>
            <input
              className="field"
              type="search"
              placeholder="Nhập tên, email, SĐT hoặc User ID..."
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
          <label className="field-wrap admin-core-grow">
            <span>Lọc theo User ID</span>
            <input
              className="field"
              type="search"
              placeholder="Nhập User ID (UUID)..."
              value={userIdInput}
              onChange={(event) => {
                setUserIdInput(event.target.value);
                if (filterError) setFilterError("");
              }}
            />
          </label>
          <label className="field-wrap">
            <span>Vai trò</span>
            <select
              className="select-field"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả vai trò</option>
              <option value="Buyer">Người mua</option>
              <option value="Seller">Người bán</option>
              <option value="SupportStaff">Nhân viên</option>
              <option value="Admin">Quản trị viên</option>
            </select>
          </label>
          <label className="field-wrap">
            <span>Trạng thái</span>
            <select
              className="select-field"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Active">Đang hoạt động</option>
              <option value="Banned">Đã cấm</option>
              <option value="PendingVerification">Chờ xác thực</option>
              <option value="Deleted">Đã xóa</option>
            </select>
          </label>
          <div className="admin-core-filter-buttons">
            <button type="submit" className="button button-primary">
              Tìm kiếm
            </button>
            {(keyword || search || userIdInput || userIdFilter || role || status || filterError) && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setKeyword("");
                  setSearch("");
                  setUserIdInput("");
                  setUserIdFilter("");
                  setFilterError("");
                  setRole("");
                  setStatus("");
                  setPage(1);
                }}
              >
                Đặt lại
              </button>
            )}
          </div>
        </form>

        {filterError && <Notice tone="danger" role="alert">{filterError}</Notice>}

        {users.error && <ErrorState cause={users.error} operation="read" onRetry={users.reload} />}

        {records.length ? (
          <div className="table-scroll">
            <table className="data-table admin-core-table admin-core-fixed">
              <thead>
                <tr>
                  <th style={{ width: "27%" }}>Người dùng</th>
                  <th style={{ width: "23%" }}>Email</th>
                  <th style={{ width: "17%" }}>Vai trò chính</th>
                  <th style={{ width: "14%" }}>Uy tín</th>
                  <th style={{ width: "19%" }}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {records.map((user) => (
                  <tr
                    key={userId(user)}
                    className="clickable-row"
                    onClick={() => select(userId(user))}
                    title="Nhấn để xem chi tiết & quản trị tài khoản"
                  >
                    <td>
                      <div className="admin-user-cell">
                        <AdminUserAvatar
                          avatarUrl={user.avatarUrl}
                          name={userName(user)}
                          email={user.email}
                        />
                        <div className="admin-user-cell-copy">
                          <button
                            type="button"
                            className="user-cell-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              select(userId(user));
                            }}
                          >
                            <strong><TruncatedText text={userName(user)} label="Tên người dùng" maxWidth={165} /></strong>
                            {user.username && <small><TruncatedText text={`@${user.username}`} label="Tên đăng nhập" maxWidth={165} /></small>}
                          </button>
                          <div className="admin-core-under" onClick={(e) => e.stopPropagation()}>
                            <CopyableId id={userId(user)} />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td><TruncatedText text={user.email} label="Email" maxWidth={220} /></td>
                    <td>
                      <Badge tone={roleTone(getPrimaryRole(user))}>
                        {roleLabel(getPrimaryRole(user))}
                      </Badge>
                    </td>
                    <td>
                      <div>
                        {user.isSeller && <small className="admin-core-muted">Người mua: </small>}
                        <strong>{user.reputationScore ?? 50}</strong>
                        {user.trustLevel && (
                          <small className="admin-core-muted">
                            {" "}({statusLabel(TRUST_LEVEL, user.trustLevel)})
                          </small>
                        )}
                      </div>
                      {user.isSeller && (
                        <div>
                          <small className="admin-core-muted">Người bán: </small>
                          <strong className="admin-core-score-seller">{user.sellerReputationScore ?? 50}</strong>
                          {user.sellerTrustLevel && (
                            <small className="admin-core-muted">
                              {" "}({statusLabel(TRUST_LEVEL, user.sellerTrustLevel)})
                            </small>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge tone={userStatusTone(user.status)}>
                        {userStatusLabel(user.status)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : users.loading ? (
          <TableSkeleton rows={6} cols={5} label="Đang tải tài khoản…" />
        ) : (
          <NoData
            title={
              users.error
                ? "Không tải được tài khoản"
                : "Không có tài khoản phù hợp"
            }
          />
        )}

        {users.data && (
          <AdminPagination
            page={page}
            pageSize={users.data.limit}
            totalItems={users.data.total}
            loading={users.loading}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
            itemLabel="tài khoản"
          />
        )}
      </Card>

      {/* Modal 1: User Detail & Operations */}
      {Boolean(selected) && (
        <Modal
          open
          size="lg"
          panelClassName="admin-core-dialog"
          title="Chi tiết & Quản trị tài khoản"
          busy={busy}
          onClose={close}
          footer={detail.data ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={close}
              disabled={busy}
            >
              Đóng
            </button>
          ) : undefined}
        >
            <div className="admin-core-meta">
              <span>Mã người dùng (User ID):</span>
              <CopyableId id={selected} showFull />
            </div>

            {detail.loading && <NoData title="Đang tải thông tin tài khoản…" />}
            {detail.error && <ErrorState cause={detail.error} operation="read" onRetry={detail.reload} />}
            {error && (
              <Notice as="div" tone="danger" role="alert" className="admin-core-error">
                <p>{error.message}</p>
                {error.traceId && (
                  <button
                    type="button"
                    className="button button-secondary button-small admin-core-trace"
                    onClick={() => void copyTraceId(error.traceId!)}
                  >
                    {copiedTrace ? "Đã sao chép Trace ID" : `Copy Trace ID: ${error.traceId}`}
                  </button>
                )}
              </Notice>
            )}
            {saved && (
              <Notice tone="success" role="status">
                {saved}
              </Notice>
            )}

            {detail.data && (
              <>
                <div className="admin-user-hero">
                  <AdminUserAvatar
                    avatarUrl={detail.data.avatarUrl}
                    name={userName(detail.data)}
                    email={detail.data.email}
                    size="lg"
                  />
                  <div className="admin-user-hero-copy">
                    <strong>{userName(detail.data)}</strong>
                    <small>{detail.data.username ? `@${detail.data.username} · ` : ""}{detail.data.email}</small>
                  </div>
                  <div className="admin-user-hero-badges">
                    <Badge tone={roleTone(getPrimaryRole(detail.data))}>
                      {roleLabel(getPrimaryRole(detail.data))}
                    </Badge>
                    <Badge tone={userStatusTone(detail.data.status)}>
                      {userStatusLabel(detail.data.status)}
                    </Badge>
                  </div>
                </div>

                <div className="admin-detail-grid-2col">
                  {/* Cột 1: Thông tin cá nhân & Liên hệ */}
                  <div className="admin-core-facts">
                    <div className="info-row">
                      <span>Họ và tên</span>
                      <strong>{userName(detail.data)}</strong>
                    </div>
                    <div className="info-row">
                      <span>Email</span>
                      <strong>{detail.data.email}</strong>
                    </div>
                    {detail.data.username && (
                      <div className="info-row">
                        <span>Tên đăng nhập</span>
                        <strong>@{detail.data.username}</strong>
                      </div>
                    )}
                    <div className="info-row">
                      <span>Số điện thoại</span>
                      <strong>{detail.data.phoneNumber ?? "—"}</strong>
                    </div>
                    {detail.data.identifyNumber && (
                      <div className="info-row">
                        <span>Số CCCD/Định danh (PII)</span>
                        <div className="admin-core-inline">
                          <strong>
                            {showFullCccd
                              ? detail.data.identifyNumber
                              : maskIdentifyNumber(detail.data.identifyNumber)}
                          </strong>
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={() => setShowFullCccd((prev) => !prev)}
                          >
                            {showFullCccd ? "Ẩn bớt" : "Hiện"}
                          </button>
                        </div>
                      </div>
                    )}
                    {detail.data.address && (
                      <div className="info-row">
                        <span>Địa chỉ</span>
                        <strong>{detail.data.address}</strong>
                      </div>
                    )}
                  </div>

                  {/* Cột 2: Vai trò, Trạng thái & Uy tín */}
                  <div className="admin-core-facts">
                    <div className="info-row">
                      <span>Vai trò chính</span>
                      <Badge tone={roleTone(getPrimaryRole(detail.data))}>
                        {roleLabel(getPrimaryRole(detail.data))}
                      </Badge>
                    </div>
                    <div className="info-row">
                      <span>Trạng thái</span>
                      <Badge tone={userStatusTone(detail.data.status)}>
                        {userStatusLabel(detail.data.status)}
                      </Badge>
                    </div>
                    {detail.data.reputationScore != null && (
                      <div className="info-row">
                        <span>Điểm uy tín người mua</span>
                        <strong>
                          {detail.data.reputationScore} ({statusLabel(TRUST_LEVEL, detail.data.trustLevel ?? "Standard")})
                        </strong>
                      </div>
                    )}
                    {(detail.data.isSeller || detail.data.sellerReputationScore != null) && (
                      <div className="info-row">
                        <span>Điểm uy tín người bán</span>
                        <strong>
                          {detail.data.sellerReputationScore ?? 50} ({statusLabel(TRUST_LEVEL, detail.data.sellerTrustLevel ?? "Standard")})
                        </strong>
                      </div>
                    )}
                    {detail.data.createdAt && (
                      <div className="info-row">
                        <span>Ngày tạo tài khoản</span>
                        <strong>{formatDateTimeVN(detail.data.createdAt)}</strong>
                      </div>
                    )}
                    {currentStatus === "BANNED" && detail.data.banReason && (
                      <div className="info-row is-danger">
                        <span>Lý do khóa</span>
                        <strong>{detail.data.banReason}</strong>
                      </div>
                    )}
                  </div>
                </div>

                {Boolean(detail.data.isSeller || detail.data.sellerProfile) && (
                  <div className="admin-core-section">
                    <div className="admin-core-section-head">
                      <h3>Hồ sơ & Trạng thái Shop</h3>
                      <div className="admin-core-inline">
                        <Badge tone={sellerShopStatusTone(detail.data.sellerProfile?.status)}>
                          {sellerShopStatusLabel(detail.data.sellerProfile?.status)}
                        </Badge>
                        {Boolean(detail.data.sellerProfile) && (
                          (detail.data.sellerProfile?.status ?? "").toLowerCase() === "suspended" ? (
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              disabled={busy}
                              onClick={() => {
                                resetActionState();
                                setAction("reactivateShop");
                              }}
                            >
                              Mở lại Shop
                            </button>
                          ) : (detail.data.sellerProfile?.status ?? "").toLowerCase() === "approved" ? (
                            <button
                              type="button"
                              className="button button-danger button-small"
                              disabled={busy}
                              onClick={() => {
                                resetActionState();
                                setAction("suspendShop");
                              }}
                            >
                              Đình chỉ Shop
                            </button>
                          ) : null
                        )}
                      </div>
                    </div>
                    <div className="admin-detail-grid-2col">
                      <div className="admin-core-facts">
                        <div className="info-row">
                          <span>Tên gian hàng</span>
                          <strong>{detail.data.sellerProfile?.shopName || "Gian hàng cá nhân"}</strong>
                        </div>
                        {detail.data.sellerProfile?.hotline && (
                          <div className="info-row">
                            <span>Hotline shop</span>
                            <strong>{detail.data.sellerProfile.hotline}</strong>
                          </div>
                        )}
                      </div>
                      <div className="admin-core-facts">
                        {detail.data.sellerProfile?.businessEmail && (
                          <div className="info-row">
                            <span>Email doanh nghiệp</span>
                            <strong>{detail.data.sellerProfile.businessEmail}</strong>
                          </div>
                        )}
                        {detail.data.sellerProfile?.pickupAddress && (
                          <div className="info-row">
                            <span>Địa chỉ kho (GHN)</span>
                            <strong>{detail.data.sellerProfile.pickupAddress}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {((detail.data.reputationLogs && detail.data.reputationLogs.length > 0) || showReputationHistory) && (
                  <div className="admin-core-section">
                    <div className="admin-core-section-head">
                      <h3>
                        Lịch sử biến động điểm uy tín
                      </h3>
                      {reputationLoading && <small className="admin-core-muted">Đang tải…</small>}
                    </div>

                    {reputationLoading ? (
                      <p className="admin-core-hint">
                        Đang truy vấn lịch sử uy tín từ máy chủ…
                      </p>
                    ) : (reputationLogs.length > 0 || (detail.data.reputationLogs && detail.data.reputationLogs.length > 0)) ? (
                      <div className="admin-core-log-list">
                        {(reputationLogs.length > 0 ? reputationLogs : detail.data.reputationLogs ?? []).map((log: AdminUserReputationLog, idx: number) => {
                          const delta = Number(log.changeAmount ?? log.delta ?? 0);
                          const isPositive = delta > 0;
                          return (
                            <div
                              key={log.id || log.logId || idx}
                              className="admin-core-log"
                            >
                              <div className="admin-core-log-head">
                                <span className="admin-core-inline">
                                  <Badge tone={String(log.targetRole ?? "").toLowerCase() === "seller" ? "amber" : "slate"}>
                                    {roleLabel(log.targetRole ?? "Buyer")}
                                  </Badge>
                                  <strong className={isPositive ? "admin-core-up" : delta < 0 ? "admin-core-down" : undefined}>
                                    {isPositive ? `+${delta}` : delta} điểm
                                  </strong>
                                  {log.scoreAfter != null && (
                                    <span className="admin-core-muted">
                                      (Sau: {log.scoreAfter})
                                    </span>
                                  )}
                                </span>
                                <small className="admin-core-muted">
                                  {formatDateTimeVN(log.createdAt)}
                                </small>
                              </div>
                              {(log.note || log.reason) && (
                                <div>
                                  Lý do:{" "}
                                  <strong>{formatReputationNote(log.note, log.reason)}</strong>
                                  {log.reason && log.note && (
                                    <span className="admin-core-muted">
                                      {" "}({statusLabel(REPUTATION_CHANGE_REASON, log.reason)})
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="admin-core-hint">
                        Chưa có dữ liệu biến động điểm uy tín nào được ghi nhận cho tài khoản này.
                      </p>
                    )}
                  </div>
                )}

                {/* Khung hành động quản trị & Chế tài (Dàn 2 cột ngang hàng) */}
                <div className="admin-modal-actions-grid admin-core-action-groups">
                  {/* Phân nhóm tác vụ 1: Thao tác hồ sơ & Quản trị thông thường */}
                  <div className="admin-core-box">
                    <div>
                      <h3>
                        Thao tác quản trị tài khoản
                      </h3>
                      <p>
                        Chỉnh sửa thông tin hồ sơ và điều chỉnh điểm uy tín của thành viên.
                      </p>
                    </div>
                    <div className="admin-core-buttons">
                      <button
                        type="button"
                        className="button button-secondary button-small admin-core-toggle"
                        aria-pressed={action === "editProfile"}
                        disabled={busy}
                        onClick={openEditProfileAction}
                      >
                        Cập nhật hồ sơ
                      </button>
                      <button
                        type="button"
                        className="button button-secondary button-small admin-core-toggle"
                        aria-pressed={action === "reputation"}
                        disabled={busy}
                        onClick={openReputationAction}
                      >
                        Chỉnh điểm uy tín
                      </button>
                      <button
                        type="button"
                        className="button button-secondary button-small admin-core-toggle"
                        aria-pressed={showReputationHistory}
                        disabled={busy}
                        onClick={toggleReputationHistory}
                      >
                        {showReputationHistory ? "Ẩn lịch sử uy tín" : "Nhật ký uy tín"}
                      </button>
                    </div>
                  </div>

                  {/* Phân nhóm tác vụ 2: Vùng chế tài & nguy hiểm (Danger Zone) */}
                  <div className="admin-core-box is-danger">
                    <div>
                      <h3>
                        Vùng chế tài & xử lý vi phạm
                      </h3>
                      <p>
                        Các hành động này ảnh hưởng trực tiếp đến quyền truy cập hoặc xóa tài khoản khỏi sàn.
                      </p>
                    </div>
                    <div className="admin-core-buttons">
                      {currentStatus !== "BANNED" && currentStatus !== "DELETED" && (
                        <button
                          type="button"
                          className="button button-danger button-small admin-core-toggle"
                          aria-pressed={action === "ban"}
                          disabled={busy}
                          onClick={() => {
                            resetActionState();
                            setAction("ban");
                          }}
                        >
                          Khóa tài khoản (Ban)
                        </button>
                      )}
                      {currentStatus === "BANNED" && (
                        <button
                          type="button"
                          className="button button-secondary button-small admin-core-toggle"
                          aria-pressed={action === "unban"}
                          disabled={busy}
                          onClick={() => {
                            resetActionState();
                            setAction("unban");
                          }}
                        >
                          Mở khóa tài khoản
                        </button>
                      )}
                      {currentStatus !== "DELETED" && (
                        <button
                          type="button"
                          className="button button-danger button-small admin-core-toggle"
                          aria-pressed={action === "delete"}
                          disabled={busy}
                          onClick={() => {
                            resetActionState();
                            setAction("delete");
                          }}
                        >
                          Xóa mềm
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Khung thao tác hành động đang chọn (Active Action Panel) */}
                {action && (
                  <div className={`admin-core-panel${action === "ban" || action === "delete" || action === "suspendShop" ? " is-danger" : ""}`}>
                    <div className="admin-core-panel-head">
                      <h3>
                        {action === "roles" && "Bổ nhiệm & Quản lý vai trò"}
                        {action === "editProfile" && "Cập nhật hồ sơ tài khoản"}
                        {action === "reputation" && "Điều chỉnh điểm uy tín"}
                        {action === "ban" && "Chế tài: Khóa tài khoản (Ban)"}
                        {action === "unban" && "Khôi phục: Mở khóa tài khoản"}
                        {action === "delete" && "Cảnh báo: Xóa mềm tài khoản"}
                        {action === "suspendShop" && "Đình chỉ hoạt động gian hàng (Shop)"}
                        {action === "reactivateShop" && "Mở lại hoạt động gian hàng (Shop)"}
                      </h3>
                      <button
                        type="button"
                        className="admin-modal-close-btn"
                        onClick={() => resetActionState()}
                        disabled={busy}
                        aria-label="Đóng form"
                        title="Đóng form"
                      >
                        ✕
                      </button>
                    </div>

                {action === "roles" && (
                  <form className="admin-core-form" onSubmit={(event) => void submitAction(event)}>
                    <label className="field-wrap">
                      Vai trò chính
                      <select
                        className="select-field"
                        value={roleForm.roleCode}
                        onChange={(event) => setRoleForm((value) => ({ ...value, roleCode: event.target.value }))}
                      >
                        <option value="Buyer">Buyer (Người mua)</option>
                        <option value="SupportStaff">SupportStaff (Nhân viên vận hành)</option>
                        <option value="Admin">Admin (Quản trị viên)</option>
                        {canonicalRoleCode(getPrimaryRole(detail.data)) === "Seller" && (
                          <option value="Seller">Seller (Người bán)</option>
                        )}
                      </select>
                    </label>
                    <p className="admin-core-hint">Vai trò Seller chỉ được cấp qua quy trình duyệt hồ sơ người bán.</p>
                    <label className="field-wrap">
                      Lý do thay đổi vai trò
                      <textarea
                        className="textarea-field"
                        required
                        value={roleForm.reason}
                        onChange={(event) => setRoleForm((value) => ({ ...value, reason: event.target.value }))}
                      />
                    </label>
                    <div className="action-row">
                      <button className="button button-primary" disabled={busy || !roleForm.reason.trim() || roleForm.roleCode === canonicalRoleCode(getPrimaryRole(detail.data))}>
                        {busy ? "Đang lưu…" : "Lưu vai trò"}
                      </button>
                      <button type="button" className="button button-secondary" disabled={busy} onClick={() => setAction(null)}>
                        Hủy
                      </button>
                    </div>
                  </form>
                )}

                {/* Form for Ban / Unban / Delete */}
                {(action === "ban" || action === "unban" || action === "delete") && (
                  <form
                    className="admin-core-form"
                    onSubmit={(event) => void submitAction(event)}
                  >
                    {action === "ban" && (
                      <p className="admin-core-hint">
                        Hiện dùng Ban để khóa tài khoản; toàn bộ phiên đăng nhập của người dùng sẽ bị thu hồi ngay lập tức.
                      </p>
                    )}
                    <label className="field-wrap">
                      <span>
                        Lý do {action === "ban" ? "khóa" : action === "unban" ? "mở khóa" : "xóa"}{" "}
                        <span className="admin-core-required">*</span>
                      </span>
                      <textarea
                        className="textarea-field"
                        required
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </label>

                    {action === "ban" && (
                      <>
                        <label className="field-wrap">
                          Phân loại vi phạm (tùy chọn)
                          <select
                            className="select-field"
                            value={banCustomClause ? "OTHER" : banPolicyClauseCode}
                            onChange={(e) => {
                              if (e.target.value === "OTHER") {
                                setBanCustomClause(true);
                                setBanPolicyClauseCode("");
                              } else {
                                setBanCustomClause(false);
                                setBanPolicyClauseCode(e.target.value);
                              }
                            }}
                          >
                            {ACCOUNT_BAN_POLICY_CLAUSES.map((clause) => (
                              <option key={clause.code} value={clause.code}>
                                {clause.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {banCustomClause && (
                          <label className="field-wrap">
                            Nhập phân loại vi phạm riêng
                            <input
                              type="text"
                              className="field"
                              maxLength={100}
                              placeholder="Ví dụ: Lạm dụng hoàn tiền, tạo tài khoản ảo số lượng lớn..."
                              value={banPolicyClauseCode}
                              onChange={(e) => setBanPolicyClauseCode(e.target.value)}
                            />
                          </label>
                        )}
                        <label className="field-wrap">
                          URL bằng chứng vi phạm (mỗi dòng một URL)
                          <textarea
                            className="textarea-field"
                            rows={3}
                            placeholder="https://evidence.example.com/proof1.png&#10;https://evidence.example.com/proof2.pdf"
                            value={banEvidenceUrls}
                            onChange={(e) => setBanEvidenceUrls(e.target.value)}
                          />
                        </label>
                      </>
                    )}

                    <div className="action-row">
                      <button className={"button " + (action === "ban" || action === "delete" ? "button-danger" : "button-primary")} disabled={busy || !reason.trim()}>
                        {busy ? "Đang xử lý…" : "Xác nhận"}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => resetActionState()}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}

                {/* Form for Suspend Shop */}
                {action === "suspendShop" && (
                  <form
                    className="admin-core-form"
                    onSubmit={(event) => void submitAction(event)}
                  >
                    <Notice as="div" tone="warning">
                      Đình chỉ Shop sẽ đóng quyền bán hàng (ShopStatus = Suspended), nhưng vẫn bảo toàn quyền mua sắm cá nhân của người dùng.
                    </Notice>
                    <label className="field-wrap">
                      <span>Lý do đình chỉ gian hàng <span className="admin-core-required">*</span></span>
                      <textarea
                        className="textarea-field"
                        required
                        maxLength={1000}
                        placeholder="Nhập lý do chi tiết..."
                        value={suspendReason}
                        onChange={(event) => setSuspendReason(event.target.value)}
                      />
                    </label>
                    <label className="field-wrap">
                      Thời hạn đình chỉ
                      <select
                        className="select-field"
                        value={suspendDurationDays}
                        onChange={(e) => setSuspendDurationDays(e.target.value)}
                      >
                        <option value="3">3 ngày</option>
                        <option value="7">7 ngày (1 tuần)</option>
                        <option value="14">14 ngày (2 tuần)</option>
                        <option value="30">30 ngày (1 tháng)</option>
                        <option value="90">90 ngày (3 tháng)</option>
                        <option value="">Không thời hạn (Cho đến khi mở lại)</option>
                      </select>
                    </label>
                    <label className="field-wrap">
                      Phân loại vi phạm (tùy chọn)
                      <select
                        className="select-field"
                        value={suspendCustomClause ? "OTHER" : suspendPolicyClauseCode}
                        onChange={(e) => {
                          if (e.target.value === "OTHER") {
                            setSuspendCustomClause(true);
                            setSuspendPolicyClauseCode("");
                          } else {
                            setSuspendCustomClause(false);
                            setSuspendPolicyClauseCode(e.target.value);
                          }
                        }}
                      >
                        {SELLER_POLICY_CLAUSES.map((clause) => (
                          <option key={clause.code} value={clause.code}>
                            {clause.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {suspendCustomClause && (
                      <label className="field-wrap">
                        Nhập phân loại vi phạm riêng
                        <input
                          type="text"
                          className="field"
                          maxLength={100}
                          placeholder="Ví dụ: Đóng gói sai quy cách, gửi thiếu linh kiện..."
                          value={suspendPolicyClauseCode}
                          onChange={(e) => setSuspendPolicyClauseCode(e.target.value)}
                        />
                      </label>
                    )}
                    <label className="field-wrap">
                      URL bằng chứng vi phạm (mỗi dòng một URL)
                      <textarea
                        className="textarea-field"
                        rows={2}
                        placeholder="https://..."
                        value={suspendEvidenceUrls}
                        onChange={(e) => setSuspendEvidenceUrls(e.target.value)}
                      />
                    </label>
                    <div className="action-row">
                      <button
                        className="button button-danger"
                        disabled={busy || !suspendReason.trim()}
                      >
                        {busy ? "Đang xử lý…" : "Xác nhận đình chỉ Shop"}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => resetActionState()}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}

                {/* Form for Reactivate Shop */}
                {action === "reactivateShop" && (
                  <form
                    className="admin-core-form"
                    onSubmit={(event) => void submitAction(event)}
                  >
                    <Notice as="div" tone="info">
                      Mở lại gian hàng sẽ khôi phục trạng thái hoạt động của Shop (ShopStatus = Active) và thu hồi các án phạt hạn chế bán hàng.
                    </Notice>
                    <label className="field-wrap">
                      Lý do mở lại gian hàng (tùy chọn)
                      <textarea
                        className="textarea-field"
                        maxLength={1000}
                        placeholder="Gian hàng đã khắc phục đầy đủ vi phạm / khiếu nại thành công..."
                        value={reactivateReason}
                        onChange={(event) => setReactivateReason(event.target.value)}
                      />
                    </label>
                    <div className="action-row">
                      <button
                        className="button button-primary"
                        disabled={busy}
                      >
                        {busy ? "Đang xử lý…" : "Xác nhận mở lại Shop"}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => resetActionState()}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}

                {/* Form for Edit Profile (PUT /api/v1/admin/users/{id}) */}
                {action === "editProfile" && (
                  <form
                    className="admin-core-form"
                    onSubmit={(event) => void submitAction(event)}
                  >
                    <div className="form-grid">
                      <label className="field-wrap">
                        <span>Họ (First Name) <span className="admin-core-required">*</span></span>
                        <input
                          className="field"
                          required
                          value={profileForm.firstName}
                          onChange={(e) =>
                            setProfileForm((prev) => ({ ...prev, firstName: e.target.value }))
                          }
                        />
                      </label>
                      <label className="field-wrap">
                        <span>Tên (Last Name) <span className="admin-core-required">*</span></span>
                        <input
                          className="field"
                          required
                          value={profileForm.lastName}
                          onChange={(e) =>
                            setProfileForm((prev) => ({ ...prev, lastName: e.target.value }))
                          }
                        />
                      </label>
                      <label className="field-wrap">
                        Số điện thoại
                        <input
                          className="field"
                          value={profileForm.phoneNumber}
                          onChange={(e) =>
                            setProfileForm((prev) => ({ ...prev, phoneNumber: e.target.value }))
                          }
                        />
                      </label>
                      <label className="field-wrap">
                        Trạng thái
                        <select
                          className="select-field"
                          value={profileForm.status}
                          onChange={(e) =>
                            setProfileForm((prev) => ({ ...prev, status: e.target.value }))
                          }
                        >
                          <option value="Active">Đang hoạt động</option>
                          <option value="PendingVerification">Chờ xác thực</option>
                        </select>
                      </label>
                    </div>
                    <label className="field-wrap">
                      <span>Lý do cập nhật hồ sơ <span className="admin-core-required">*</span></span>
                      <input
                        className="field"
                        required
                        value={profileForm.reason}
                        onChange={(e) =>
                          setProfileForm((prev) => ({ ...prev, reason: e.target.value }))
                        }
                      />
                    </label>
                    <div className="action-row">
                      <button type="submit" className="button button-primary" disabled={busy}>
                        {busy ? "Đang lưu…" : "Lưu thay đổi hồ sơ"}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => setAction(null)}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}

                {/* Form for Adjust Reputation (PATCH /api/v1/admin/users/{id}/reputation) */}
                {action === "reputation" && (() => {
                  const isEligibleSeller = Boolean(
                    detail.data?.isSeller ||
                    (detail.data?.roles ?? []).some((r: string) => r.toLowerCase() === "seller")
                  );
                  const currentScore = repForm.targetRole === "Seller"
                    ? (detail.data.sellerReputationScore ?? 50)
                    : (detail.data.reputationScore ?? 50);
                  const delta = parseInt(repForm.scoreDelta || "0", 10) || 0;
                  const projectedScore = Math.max(0, currentScore + delta);

                  return (
                    <form
                      className="admin-core-form"
                      onSubmit={(event) => void submitAction(event)}
                    >
                      {/* Chọn quỹ điểm */}
                      <div className="admin-core-facts">
                        <p className="admin-core-label">
                          Quỹ điểm áp dụng
                        </p>
                        {isEligibleSeller ? (
                          <div className="admin-core-buttons">
                            <button
                              type="button"
                              className="button button-secondary button-small admin-core-toggle"
                              aria-pressed={repForm.targetRole === "Buyer"}
                              onClick={() => setRepForm((prev) => ({ ...prev, targetRole: "Buyer" }))}
                            >
                              Người mua (Buyer)
                            </button>
                            <button
                              type="button"
                              className="button button-secondary button-small admin-core-toggle"
                              aria-pressed={repForm.targetRole === "Seller"}
                              onClick={() => setRepForm((prev) => ({ ...prev, targetRole: "Seller" }))}
                            >
                              Người bán (Seller)
                            </button>
                          </div>
                        ) : (
                          <div className="admin-core-buttons">
                            <Badge tone="slate">Buyer (Người mua)</Badge>
                            <span className="admin-core-muted">
                              Tài khoản chưa kích hoạt vai trò Seller
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Khối xem trước biến động điểm (Score Preview) */}
                      <div className={`admin-core-preview${delta > 0 ? " is-up" : delta < 0 ? " is-down" : ""}`}>
                        <div>
                          <small>Điểm hiện tại</small>
                          <strong>{currentScore}</strong>
                        </div>
                        <div>
                          <small>Biến động</small>
                          <strong className={delta > 0 ? "admin-core-up" : delta < 0 ? "admin-core-down" : "admin-core-muted"}>
                            {delta > 0 ? `+${delta}` : delta}
                          </strong>
                        </div>
                        <div>
                          <small>Điểm sau điều chỉnh</small>
                          <strong className={delta > 0 ? "admin-core-up" : delta < 0 ? "admin-core-down" : undefined}>
                            {projectedScore}
                          </strong>
                        </div>
                      </div>

                      {/* Chọn nhanh & Nhập điểm */}
                      <div className="field-wrap">
                        <span>
                          Số điểm điều chỉnh (-50 đến +50, khác 0) <span className="admin-core-required">*</span>
                        </span>
                        <div className="admin-core-buttons">
                          {[5, 10, 20].map((num) => (
                            <button
                              key={num}
                              type="button"
                              className="button button-secondary button-small admin-core-delta is-up"
                              aria-pressed={repForm.scoreDelta === String(num)}
                              onClick={() => setRepForm((prev) => ({ ...prev, scoreDelta: String(num) }))}
                            >
                              +{num}
                            </button>
                          ))}
                          {[-5, -10, -20].map((num) => (
                            <button
                              key={num}
                              type="button"
                              className="button button-secondary button-small admin-core-delta is-down"
                              aria-pressed={repForm.scoreDelta === String(num)}
                              onClick={() => setRepForm((prev) => ({ ...prev, scoreDelta: String(num) }))}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                        <input
                          className="field"
                          type="number"
                          min="-50"
                          max="50"
                          step="1"
                          required
                          placeholder="Hoặc nhập số điểm (-50 đến +50)..."
                          value={repForm.scoreDelta}
                          onChange={(e) =>
                            setRepForm((prev) => ({ ...prev, scoreDelta: e.target.value }))
                          }
                        />
                      </div>

                      {/* Lý do điều chỉnh */}
                      <label className="field-wrap">
                        <span className="admin-core-label-row">
                          <span>
                            Lý do điều chỉnh <span className="admin-core-required">*</span>
                          </span>
                          <small className={`admin-core-count${repForm.reason.trim().length < 10 ? " is-short" : ""}`}>
                            {repForm.reason.length}/500 ký tự (tối thiểu 10)
                          </small>
                        </span>
                        <textarea
                          className="textarea-field"
                          required
                          minLength={10}
                          maxLength={500}
                          rows={3}
                          placeholder="Nhập lý do chi tiết tối thiểu 10 ký tự (ví dụ: Khách hàng xử lý khiếu nại tích cực, vi phạm thời gian phản hồi...)"
                          value={repForm.reason}
                          onChange={(e) =>
                            setRepForm((prev) => ({ ...prev, reason: e.target.value }))
                          }
                        />
                      </label>

                      {/* Nút hành động */}
                      <div className="action-row">
                        <button
                          type="submit"
                          className="button button-primary"
                          disabled={busy || !delta || repForm.reason.trim().length < 10}
                        >
                          {busy ? "Đang cập nhật…" : "Xác nhận chỉnh điểm"}
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={busy}
                          onClick={() => resetActionState()}
                        >
                          Hủy
                        </button>
                      </div>
                    </form>
                  );
                })()}
                  </div>
                )}

              </>
            )}
        </Modal>
      )}

      {/* Modal 2: Create Internal / System User (POST /api/v1/admin/users) */}
      {createOpen && (
        <Modal
          open
          size="md"
          panelClassName="admin-core-dialog"
          title="Khởi tạo tài khoản mới"
          busy={busy}
          onClose={() => setCreateOpen(false)}
          footer={<>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setCreateOpen(false)}
            >
              Hủy
            </button>
            <button type="submit" form="admin-create-user" className="button button-primary" disabled={busy}>
              {busy ? "Đang khởi tạo…" : "Tạo tài khoản"}
            </button>
          </>}
        >
            <p className="admin-core-meta">
              Khởi tạo tài khoản quản trị hoặc nhân viên mới trong hệ thống.
            </p>

            {error && (
              <Notice as="div" tone="danger" role="alert" className="admin-core-error">
                <p>{error.message}</p>
                {error.traceId && (
                  <button
                    type="button"
                    className="button button-secondary button-small admin-core-trace"
                    onClick={() => void copyTraceId(error.traceId!)}
                  >
                    {copiedTrace ? "Đã sao chép Trace ID" : `Copy Trace ID: ${error.traceId}`}
                  </button>
                )}
              </Notice>
            )}

            <form id="admin-create-user" className="admin-core-form" onSubmit={(e) => void submitCreateUser(e)}>
              <div className="form-grid">
                <EmailInput
                  label={<>Email đăng nhập <span className="admin-core-required">*</span></>}
                  required
                  placeholder="staff.new@nexus.local"
                  value={createForm.email}
                  onChange={(next) => setCreateForm((prev) => ({ ...prev, email: next }))}
                />

                <label className="field-wrap">
                  <span>Mật khẩu khởi tạo (8 – 72 ký tự) <span className="admin-core-required">*</span></span>
                  <input
                    className="field"
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    placeholder="Nhập mật khẩu an toàn..."
                    value={createForm.password}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                  />
                </label>

                <label className="field-wrap">
                  <span>Họ (First Name) <span className="admin-core-required">*</span></span>
                  <input
                    className="field"
                    required
                    value={createForm.firstName}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, firstName: e.target.value }))
                    }
                  />
                </label>

                <label className="field-wrap">
                  <span>Tên (Last Name) <span className="admin-core-required">*</span></span>
                  <input
                    className="field"
                    required
                    value={createForm.lastName}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, lastName: e.target.value }))
                    }
                  />
                </label>

                <label className="field-wrap">
                  Username (3 – 50 ký tự, tùy chọn)
                  <input
                    className="field"
                    minLength={3}
                    maxLength={50}
                    value={createForm.username}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                  />
                </label>

                <label className="field-wrap">
                  Số điện thoại
                  <input
                    className="field"
                    value={createForm.phoneNumber}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, phoneNumber: e.target.value }))
                    }
                  />
                </label>
              </div>

              <label className="field-wrap">
                <span>Vai trò chính (1-User 1-Primary-Role) <span className="admin-core-required">*</span></span>
                <select
                  className="select-field"
                  value={createForm.roleCode}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, roleCode: e.target.value }))
                  }
                >
                  <option value="SupportStaff">Staff (Nhân viên vận hành - SupportStaff)</option>
                  <option value="Admin">Admin (Quản trị viên hệ thống)</option>
                  <option value="Buyer">Buyer (Người mua / Khách hàng)</option>
                </select>
                <small className="admin-core-hint">
                  Lưu ý: Vai trò Seller không được phép tạo trực tiếp bởi Admin (CANNOT_CREATE_SELLER) mà bắt buộc qua quy trình duyệt hồ sơ KYC.
                </small>
              </label>

            </form>
        </Modal>
      )}
        </>
      )}
    </div>
  );
}

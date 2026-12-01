"use client";

import { useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import {
  AdminPagination,
  Badge,
  Card,
  NoData,
  PageHeading,
  TruncatedText,
} from "@/components/ui/Primitives";
import { CopyableId } from "@/components/ui/CopyableId";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  adminPenaltiesService,
  penaltyStatusLabel,
  penaltyStatusTone,
  penaltyTypeLabel,
  penaltyViolationTypeLabel,
  targetRoleTone,
} from "./services/admin-penalties.service";
import { extractAdminError, formatPolicyClause } from "./services/admin-helpers";
import "./admin-core.css";

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function AdminPenaltiesScreen() {
  const isStaff = usePathname().startsWith("/staff/");
  const [userIdFilter, setUserIdFilter] = useState("");
  const [userIdInput, setUserIdInput] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState("");

  // Revoke state
  const [showRevokeForm, setShowRevokeForm] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [saved, setSaved] = useState("");

  const [filterError, setFilterError] = useState("");

  const query = {
    page,
    limit: pageSize,
    userId: userIdFilter || undefined,
    targetRole: targetRole || undefined,
    status: status || undefined,
  };

  const penalties = useApiResource(
    `admin-penalties:${page}:${pageSize}:${userIdFilter}:${targetRole}:${status}`,
    (signal) => adminPenaltiesService.list(query, signal),
    { keepPreviousData: true },
  );

  const detail = useApiResource(
    selected ? `admin-penalty:${selected}` : null,
    (signal) => adminPenaltiesService.detail(selected, signal),
  );

  const records = penalties.data?.items ?? [];

  function handleError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError) {
      setError({ message: cause.message, traceId: cause.traceId });
    } else {
      setError(extractAdminError(cause, fallback));
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = userIdInput.trim();
    if (trimmed && !GUID_REGEX.test(trimmed)) {
      setFilterError("User ID phải là định dạng GUID hợp lệ (ví dụ: 12345678-1234-1234-1234-123456789abc).");
      return;
    }
    setFilterError("");
    setPage(1);
    setUserIdFilter(trimmed);
  }

  function openDetail(id: string) {
    setSelected(id);
    setShowRevokeForm(false);
    setRevokeReason("");
    setError(null);
    setSaved("");
  }

  function closeDetail() {
    setSelected("");
    setShowRevokeForm(false);
    setRevokeReason("");
    setError(null);
    setSaved("");
  }

  async function submitRevoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !revokeReason.trim()) return;

    setBusy(true);
    setError(null);
    setSaved("");
    try {
      await adminPenaltiesService.revoke(selected, revokeReason.trim());
      setSaved("Đã thu hồi quyết định xử phạt thành công. Quyền hạn đã được khôi phục.");
      setShowRevokeForm(false);
      setRevokeReason("");
      detail.reload();
      penalties.reload();
    } catch (cause) {
      handleError(cause, "Không thể thu hồi án phạt.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        overline={isStaff ? "Nhân viên vận hành" : "Quản trị hệ thống"}
        title="Quản lý xử phạt toàn sàn"
        description={isStaff ? "Tra cứu biên bản xử phạt vi phạm của Người mua và Gian hàng." : "Tra cứu biên bản xử phạt vi phạm của Người mua và Gian hàng. Thu hồi chế tài kỷ luật khi khắc phục vi phạm."}
        action={
          <div className="admin-core-actions">
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={penalties.loading}
              onClick={penalties.reload}
            >
              {penalties.loading ? "Đang làm mới…" : "Làm mới dữ liệu"}
            </button>
          </div>
        }
      />

      <Card className="card-pad admin-core-card">
        <form
          onSubmit={handleSearch}
          className="admin-core-filters is-bare"
        >
          <label className="field-wrap">
            <span>Tìm theo User ID (GUID)</span>
            <input
              className="field"
              placeholder="Nhập User GUID..."
              value={userIdInput}
              onChange={(e) => setUserIdInput(e.target.value)}
            />
          </label>

          <label className="field-wrap">
            <span>Đối tượng chịu phạt</span>
            <select
              className="select-field"
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả vai trò</option>
              <option value="Buyer">Buyer (Người mua)</option>
              <option value="Seller">Seller (Người bán / Shop)</option>
              <option value="Account">Account (Toàn diện)</option>
            </select>
          </label>

          <label className="field-wrap">
            <span>Trạng thái án phạt</span>
            <select
              className="select-field"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Active">Có hiệu lực (Active)</option>
              <option value="Expired">Đã hết hạn (Expired)</option>
              <option value="Revoked">Đã thu hồi (Revoked)</option>
            </select>
          </label>

          <div className="admin-core-filter-buttons">
            <button type="submit" className="button button-primary">
              Tìm kiếm
            </button>
            {(userIdFilter || targetRole || status || userIdInput || filterError) && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setUserIdInput("");
                  setUserIdFilter("");
                  setFilterError("");
                  setTargetRole("");
                  setStatus("");
                  setPage(1);
                }}
              >
                Đặt lại
              </button>
            )}
          </div>
        </form>
        {filterError && (
          <Notice tone="danger" role="alert">
            {filterError}
          </Notice>
        )}
      </Card>

      <Card className="admin-core-card">
        {penalties.loading && !records.length ? (
          <NoData title="Đang tải danh sách án phạt vi phạm…" />
        ) : penalties.error ? (
          <ErrorState cause={penalties.error} operation="read" onRetry={penalties.reload} />
        ) : !records.length ? (
          <NoData title="Không tìm thấy quyết định xử phạt nào." />
        ) : (
          <div className="table-scroll">
            <table className="data-table admin-core-table admin-core-penalties">
              <thead>
                <tr>
                  <th style={{ width: "19%" }}>Người vi phạm</th>
                  <th style={{ width: "10%" }}>Vai trò</th>
                  <th style={{ width: "14%" }}>Hình thức xử phạt</th>
                  <th style={{ width: "13%" }}>Loại vi phạm</th>
                  <th style={{ width: "16%" }}>Lý do</th>
                  <th style={{ width: "10%" }}>Trạng thái</th>
                  <th style={{ width: "9%" }}>Thời hạn</th>
                  <th style={{ width: "9%" }}>Ngày ban hành</th>
                </tr>
              </thead>
              <tbody>
                {records.map((item) => (
                  <tr
                    key={item.id}
                    className="clickable-row"
                    onClick={() => openDetail(item.id)}
                    title="Nhấn để xem chi tiết quyết định xử phạt"
                  >
                    <td className="admin-core-break">
                      <button
                        type="button"
                        className="user-cell-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(item.id);
                        }}
                        title="Bấm để xem chi tiết án phạt"
                      >
                        <strong>{item.userEmail || item.userId}</strong>
                      </button>
                      {item.userId && (
                        <div className="admin-core-under" onClick={(e) => e.stopPropagation()}>
                          <CopyableId id={item.userId} />
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge tone={targetRoleTone(item.targetRole)}>
                        {item.targetRole?.toUpperCase() === "ACCOUNT" ? "Tài khoản" : item.targetRole?.toUpperCase() === "SELLER" ? "Người bán" : item.targetRole}
                      </Badge>
                    </td>
                    <td>
                      <strong>{penaltyTypeLabel(item.penaltyApplied)}</strong>
                      {item.pointsDeducted > 0 && (
                        <span className="admin-core-deducted">
                          (-{item.pointsDeducted}đ)
                        </span>
                      )}
                    </td>
                    <td>
                      {penaltyViolationTypeLabel(item.violationType)}
                    </td>
                    <td>
                      <TruncatedText text={item.reason || "—"} label="Lý do xử phạt" maxWidth={240} />
                    </td>
                    <td>
                      <Badge tone={penaltyStatusTone(item.status)}>
                        {penaltyStatusLabel(item.status)}
                      </Badge>
                    </td>
                    <td className="admin-core-nowrap">
                      {item.expiresAt
                        ? new Date(item.expiresAt).toLocaleDateString("vi-VN")
                        : "Vô thời hạn"}
                    </td>
                    <td className="admin-core-nowrap admin-core-date">
                      {new Date(item.issuedAt).toLocaleDateString("vi-VN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {Boolean(penalties.data?.total) && (
          <AdminPagination
            page={page}
            pageSize={pageSize}
            totalItems={penalties.data?.total}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
            itemLabel="án phạt"
          />
        )}
      </Card>

      {/* Detail & Revoke Modal */}
      {Boolean(selected) && (
        <div
          className="admin-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) closeDetail();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) closeDetail();
          }}
        >
          <section
            className="admin-modal-dialog admin-modal-wide admin-penalty-detail-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="penalty-modal-title"
          >
            <div className="admin-modal-heading">
              <div>
                <h2 id="penalty-modal-title">Chi tiết quyết định xử phạt</h2>
                <p className="admin-core-meta">
                  <span>Mã biên bản: <code className="admin-core-code">{selected}</code></span>
                </p>
              </div>
              <button
                type="button"
                className="admin-modal-close-btn"
                onClick={closeDetail}
                disabled={busy}
                aria-label="Đóng popup"
                title="Đóng (Esc)"
              >
                ✕
              </button>
            </div>

            {detail.loading && <NoData title="Đang tải chi tiết biên bản xử phạt…" />}
            {detail.error && <ErrorState cause={detail.error} operation="read" onRetry={detail.reload} />}
            {error && (
              <Notice as="div" tone="danger" role="alert" className="admin-core-error">
                <p>{error.message}</p>
              </Notice>
            )}
            {saved && (
              <Notice tone="success" role="status">
                {saved}
              </Notice>
            )}

            {detail.data && (
              <div className="admin-core-form">
                <div className="admin-detail-grid-2col">
                  {/* Cột 1: Đối tượng & Án phạt */}
                  <div className="admin-core-facts">
                    <div className="info-row">
                      <span>Người vi phạm</span>
                      <strong>{detail.data.userFullName || detail.data.userEmail || "—"}</strong>
                    </div>
                    {detail.data.userEmail && (
                      <div className="info-row">
                        <span>Email tài khoản</span>
                        <strong>{detail.data.userEmail}</strong>
                      </div>
                    )}
                    <div className="info-row">
                      <span>User ID</span>
                      <code className="admin-core-code">{detail.data.userId}</code>
                    </div>
                    <div className="info-row">
                      <span>Vai trò áp dụng</span>
                      <Badge tone={targetRoleTone(detail.data.targetRole)}>
                        {detail.data.targetRole}
                      </Badge>
                    </div>
                    <div className="info-row">
                      <span>Hình thức xử phạt</span>
                      <strong>
                        {penaltyTypeLabel(detail.data.penaltyApplied)}
                        {detail.data.pointsDeducted > 0 && ` (Trừ ${detail.data.pointsDeducted} điểm)`}
                      </strong>
                    </div>
                    <div className="info-row">
                      <span>Trạng thái hiệu lực</span>
                      <Badge tone={penaltyStatusTone(detail.data.status)}>
                        {penaltyStatusLabel(detail.data.status)}
                      </Badge>
                    </div>
                  </div>

                  {/* Cột 2: Phân loại & Thời hạn */}
                  <div className="admin-core-facts">
                    <div className="info-row">
                      <span>Loại vi phạm</span>
                      <Badge tone="slate">
                        {penaltyViolationTypeLabel(detail.data.violationType)}
                      </Badge>
                    </div>
                    {detail.data.policyClauseCode && (
                      <div className="info-row">
                        <span>Phân loại vi phạm</span>
                        <strong>{formatPolicyClause(detail.data.policyClauseCode)}</strong>
                      </div>
                    )}
                    <div className="info-row">
                      <span>Thời điểm lập biên bản</span>
                      <strong>{new Date(detail.data.issuedAt).toLocaleString("vi-VN")}</strong>
                    </div>
                    <div className="info-row">
                      <span>Thời hạn thi hành</span>
                      <strong>
                        {detail.data.expiresAt
                          ? new Date(detail.data.expiresAt).toLocaleString("vi-VN")
                          : "Vô thời hạn"}
                      </strong>
                    </div>
                    {detail.data.createdBy && (
                      <div className="info-row">
                        <span>Người ban hành</span>
                        <small>{detail.data.createdBy}</small>
                      </div>
                    )}
                  </div>
                </div>

                {/* Hàng ngang: Lý do xử phạt */}
                <div className="admin-core-quote">
                  <span>
                    Lý do xử phạt
                  </span>
                  <p>
                    {detail.data.reason || "—"}
                  </p>
                </div>

                {/* Evidence URLs */}
                {Boolean(detail.data.evidenceUrls?.length) && (
                  <div className="admin-core-section">
                    <h3>
                      Tài liệu & Bằng chứng vi phạm:
                    </h3>
                    <EvidenceThumbnailGrid urls={detail.data.evidenceUrls} size={68} title="Bằng chứng xử phạt" />
                  </div>
                )}

                {/* Revoke Audit Information */}
                {String(detail.data.status).toUpperCase() === "REVOKED" && (
                  <div className="admin-core-box is-success">
                    <h3>
                      Thông tin thu hồi án phạt:
                    </h3>
                    <div className="admin-detail-grid-2col">
                      <div className="admin-core-facts">
                        {detail.data.revokedAt && (
                          <div className="info-row">
                            <span>Thời điểm thu hồi</span>
                            <strong>{new Date(detail.data.revokedAt).toLocaleString("vi-VN")}</strong>
                          </div>
                        )}
                        {detail.data.revokedBy && (
                          <div className="info-row">
                            <span>Người thực hiện</span>
                            <small>{detail.data.revokedBy}</small>
                          </div>
                        )}
                      </div>
                      <div className="admin-core-facts">
                        {detail.data.revokeReason && (
                          <div className="info-row">
                            <span>Lý do thu hồi</span>
                            <strong>{detail.data.revokeReason}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Actions */}
                {!showRevokeForm && (
                  <div className="admin-core-footer is-ruled">
                    {!isStaff && String(detail.data.status).toUpperCase() === "ACTIVE" && (
                      <button
                        type="button"
                        className="button button-danger button-small"
                        disabled={busy}
                        onClick={() => {
                          setShowRevokeForm(true);
                          setRevokeReason("");
                          setError(null);
                        }}
                      >
                        Thu hồi án phạt (Admin Revoke)
                      </button>
                    )}
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busy}
                      onClick={closeDetail}
                    >
                      Đóng
                    </button>
                  </div>
                )}

                {/* Revoke Form */}
                {showRevokeForm && (
                  <form
                    className="admin-core-form admin-core-section"
                    onSubmit={submitRevoke}
                  >
                    <Notice as="div" tone="warning">
                      Thu hồi án phạt sẽ giải phóng các hạn chế tương ứng (`Restriction`, `Suspended`), khôi phục trạng thái hoạt động bình thường cho tài khoản hoặc gian hàng.
                    </Notice>

                    <label className="field-wrap">
                      <span>Lý do thu hồi án phạt <span className="admin-core-required">*</span></span>
                      <textarea
                        className="textarea-field"
                        required
                        maxLength={1000}
                        placeholder="Nhập lý do thu hồi (khiếu nại thành công, khắc phục hậu quả, lỗi nhận định...)"
                        value={revokeReason}
                        onChange={(e) => setRevokeReason(e.target.value)}
                      />
                    </label>

                    <div className="action-row">
                      <button
                        className="button button-danger"
                        disabled={busy || !revokeReason.trim()}
                      >
                        {busy ? "Đang thu hồi…" : "Xác nhận thu hồi án phạt"}
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => setShowRevokeForm(false)}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

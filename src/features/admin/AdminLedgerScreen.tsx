"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Badge, Card, NoData, PageHeading, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ROUTES } from "@/constants/routes";
import { ApiError } from "@/lib/api/client";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { roleLabel } from "@/lib/status-labels";
import {
  getPrimaryRole,
  roleTone,
  userId,
  userName,
  userStatusLabel,
  userStatusTone,
} from "./services/admin-helpers";
import {
  adminLedgerService,
  type AdminUserWalletResponse,
  type BalanceAdjustmentResponse,
} from "./services/admin-ledger.service";
import { adminUsersService, type AdminUser } from "./services/admin-users.service";
import {
  classifyIdentifierQuery,
  computeProjectedBalance,
  findExactUserMatch,
  MAX_REASON_LENGTH,
  normalizeLookupTerm,
  validateAdjustmentInput,
  type AdjustmentType,
} from "./finance/ledger-adjustment";
import "./AdminLedgerScreen.css";

type AdjustmentHistoryEntry = BalanceAdjustmentResponse & {
  adjustmentType: AdjustmentType;
  targetUserId: string;
  targetLabel: string;
  targetSubLabel?: string;
  reason: string;
};

type PendingAdjustment = {
  targetUserId: string;
  targetLabel: string;
  targetSubLabel?: string;
  adjustmentType: AdjustmentType;
  amount: number;
  reason: string;
  currentBalance: number | null;
  projectedBalance: number | null;
  idempotencyKey: string;
};

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `adm-adj-${crypto.randomUUID()}`;
  }
  return `adm-adj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function walletStatusBadge(status?: string | null): { label: string; tone: "green" | "amber" | "slate" } {
  const key = (status ?? "").toUpperCase();
  if (key === "ACTIVE") return { label: "Đang hoạt động", tone: "green" };
  if (key === "FROZEN") return { label: "Đã đóng băng", tone: "amber" };
  return { label: status || "—", tone: "slate" };
}

export function AdminLedgerScreen() {
  const { showToast } = useToast();

  // Lookup state (supports Email, Username, or User ID)
  const [lookupInput, setLookupInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [candidates, setCandidates] = useState<AdminUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [resolvedUserId, setResolvedUserId] = useState("");

  // Target wallet state
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [walletInfo, setWalletInfo] = useState<AdminUserWalletResponse | null>(null);
  const [walletMissing, setWalletMissing] = useState(false);

  // Adjustment form state
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>("Credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  // Confirm & submission state
  const [pending, setPending] = useState<PendingAdjustment | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitFailure, setSubmitFailure] = useState<unknown>(null);

  // Session history
  const [history, setHistory] = useState<AdjustmentHistoryEntry[]>([]);

  async function loadTargetWallet(targetUid: string) {
    setWalletLoading(true);
    setWalletError("");
    setWalletInfo(null);
    setWalletMissing(false);
    try {
      const wallet = await adminLedgerService.getUserWallet(targetUid);
      if (!wallet) {
        setWalletMissing(true);
      } else {
        setWalletInfo(wallet);
      }
    } catch (cause) {
      setWalletError(
        cause instanceof ApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "Không thể tải thông tin ví của người dùng.",
      );
    } finally {
      setWalletLoading(false);
    }
  }

  async function selectUser(user: AdminUser) {
    const uid = userId(user);
    setSelectedUser(user);
    setResolvedUserId(uid);
    setLookupError("");
    setFormError("");
    await loadTargetWallet(uid);
  }

  async function resolveLookup(rawQuery: string): Promise<{ uid: string; user: AdminUser | null } | null> {
    const kind = classifyIdentifierQuery(rawQuery);
    if (kind === "empty") {
      setLookupError("Vui lòng nhập Email, Username hoặc User ID để tra cứu.");
      return null;
    }

    setSearching(true);
    setLookupError("");
    try {
      if (kind === "uuid") {
        const uid = rawQuery.trim();
        let detail: AdminUser | null = null;
        try {
          detail = await adminUsersService.detail(uid);
        } catch {
          detail = null;
        }
        setCandidates(detail ? [detail] : []);
        setSelectedUser(detail);
        setResolvedUserId(uid);
        await loadTargetWallet(uid);
        return { uid, user: detail };
      }

      const keyword = normalizeLookupTerm(rawQuery);
      const page = await adminUsersService.list({
        page: 1,
        limit: 8,
        keyword,
        role: "",
        status: "",
      });

      const items = page.items ?? [];
      setCandidates(items);

      if (items.length === 0) {
        setSelectedUser(null);
        setResolvedUserId("");
        setWalletInfo(null);
        setWalletMissing(false);
        setLookupError(`Không tìm thấy tài khoản nào khớp với "${rawQuery.trim()}".`);
        return null;
      }

      const exact = findExactUserMatch(items, rawQuery);
      if (exact) {
        await selectUser(exact);
        return { uid: userId(exact), user: exact };
      }

      if (items.length === 1) {
        await selectUser(items[0]);
        return { uid: userId(items[0]), user: items[0] };
      }

      setSelectedUser(null);
      setResolvedUserId("");
      setWalletInfo(null);
      setWalletMissing(false);
      setLookupError(`Tìm thấy ${items.length} tài khoản phù hợp. Vui lòng chọn đúng người dùng bên dưới.`);
      return null;
    } catch (cause) {
      setLookupError(
        cause instanceof ApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "Không thể tra cứu người dùng.",
      );
      return null;
    } finally {
      setSearching(false);
    }
  }

  async function handleLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searching || busy) return;
    setSuccess("");
    setFormError("");
    await resolveLookup(lookupInput);
  }

  function clearTarget() {
    setLookupInput("");
    setCandidates([]);
    setSelectedUser(null);
    setResolvedUserId("");
    setWalletInfo(null);
    setWalletMissing(false);
    setWalletError("");
    setLookupError("");
    setFormError("");
  }

  async function handleReviewAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || searching) return;
    setFormError("");
    setSuccess("");

    let targetUid = resolvedUserId;
    let targetUser = selectedUser;
    let currentWallet = walletInfo;
    let isMissingWallet = walletMissing;

    // If admin typed an identifier without clicking "Tìm" first, try resolving automatically.
    if (!targetUid && lookupInput.trim()) {
      const resolved = await resolveLookup(lookupInput);
      if (!resolved) return;
      targetUid = resolved.uid;
      targetUser = resolved.user;
      // Refresh wallet state after resolveLookup completed
      try {
        currentWallet = await adminLedgerService.getUserWallet(targetUid);
        isMissingWallet = currentWallet === null;
      } catch {
        currentWallet = null;
      }
    }

    const check = validateAdjustmentInput({
      resolvedUserId: targetUid,
      amountInput: amount,
      adjustmentType,
      reason,
      availableBalance: currentWallet?.availableBalance ?? null,
      walletExists: isMissingWallet ? false : currentWallet ? true : undefined,
    });

    if (!check.ok) {
      setFormError(check.message);
      return;
    }

    const currentBalance = currentWallet ? currentWallet.balance : null;
    const projectedBalance =
      currentBalance !== null
        ? computeProjectedBalance(currentBalance, adjustmentType, check.amount)
        : null;

    const targetLabel = targetUser ? userName(targetUser) : targetUid;
    const targetSubLabel = targetUser
      ? [targetUser.email, targetUser.username ? `@${targetUser.username}` : null].filter(Boolean).join(" · ")
      : undefined;

    setSubmitFailure(null);
    setPending({
      targetUserId: targetUid,
      targetLabel,
      targetSubLabel,
      adjustmentType,
      amount: check.amount,
      reason: check.reason,
      currentBalance,
      projectedBalance,
      idempotencyKey: generateIdempotencyKey(),
    });
  }

  async function confirmAdjustment() {
    if (!pending || busy) return;
    setBusy(true);
    setSubmitFailure(null);
    try {
      const result = await adminLedgerService.adjustBalance(
        pending.targetUserId,
        {
          amount: pending.amount,
          adjustmentType: pending.adjustmentType,
          reason: pending.reason,
        },
        pending.idempotencyKey,
      );

      setHistory((current) => [
        {
          ...result,
          adjustmentType: pending.adjustmentType,
          targetUserId: pending.targetUserId,
          targetLabel: pending.targetLabel,
          targetSubLabel: pending.targetSubLabel,
          reason: pending.reason,
        },
        ...current,
      ]);

      const message = `Đã ${pending.adjustmentType === "Credit" ? "cộng" : "trừ"} ${formatMoney(pending.amount)} cho ${pending.targetLabel}. Số dư mới: ${formatMoney(result.balanceAfter)}.`;
      setSuccess(message);
      showToast(message, "success");
      setPending(null);
      setAmount("");
      setReason("");
      await loadTargetWallet(pending.targetUserId);
    } catch (cause) {
      setSubmitFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  const parsedAmount = Number(amount);
  const hasValidPreviewAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const projectedBalance =
    walletInfo && hasValidPreviewAmount
      ? computeProjectedBalance(walletInfo.balance, adjustmentType, parsedAmount)
      : null;

  return (
    <div className="page-stack admin-ledger-page">
      <PageHeading
        overline="Tài chính & Ví"
        title="Điều chỉnh số dư ví"
        description="Tra cứu tài khoản theo Email, Username hoặc User ID và ghi nhận bút toán cộng hoặc trừ số dư có lý do đối soát."
        action={
          <div className="admin-ledger-header-actions">
            <Link className="button button-secondary button-small" href={ROUTES.admin.walletTools}>
              <Icon name="wrench" size={14} />
              Công cụ ví
            </Link>
            <Link className="button button-secondary button-small" href={ROUTES.admin.withdrawals}>
              <Icon name="arrowUp" size={14} />
              Duyệt rút tiền
            </Link>
          </div>
        }
      />

      {success && (
        <p className="form-success" role="status">
          {success}
        </p>
      )}

      <div className="split">
        {/* Column 1: User & Wallet Lookup */}
        <Card className="card-pad">
          <SectionHeading
            title="1. Chọn tài khoản & kiểm tra ví"
            hint="Nhập Email, Username (có hoặc không có @) hoặc User ID."
          />

          <form className="admin-ledger-lookup-form" onSubmit={(event) => void handleLookupSubmit(event)}>
            <div className="admin-ledger-lookup-input-wrap">
              <input
                className="field"
                value={lookupInput}
                onChange={(event) => {
                  const next = event.target.value;
                  setLookupInput(next);
                  setLookupError("");
                  if (resolvedUserId && next.trim() !== resolvedUserId) {
                    setResolvedUserId("");
                    setSelectedUser(null);
                    setWalletInfo(null);
                    setWalletMissing(false);
                    setWalletError("");
                  }
                }}
                placeholder="Email, Username (vd: nguyenvana) hoặc User ID"
                aria-label="Email, Username hoặc User ID"
              />
            </div>
            <button type="submit" className="button button-primary" disabled={searching || busy}>
              <Icon name="search" size={15} />
              {searching ? "Đang tìm…" : "Tra cứu"}
            </button>
            {(lookupInput || resolvedUserId || candidates.length > 0) && (
              <button
                type="button"
                className="button button-secondary"
                disabled={searching || busy}
                onClick={clearTarget}
              >
                Xóa
              </button>
            )}
          </form>

          <p className="admin-ledger-hint">
            Hệ thống tự nhận diện UUID hoặc tìm kiếm theo Email / Username trong danh sách tài khoản.
          </p>

          {lookupError && (
            <p className="notice" role="alert" style={{ marginTop: 12 }}>
              {lookupError}
            </p>
          )}

          {candidates.length > 1 && (
            <div className="admin-ledger-candidates">
              <div className="admin-ledger-candidates-head">
                Kết quả phù hợp ({candidates.length}) — chọn tài khoản cần điều chỉnh
              </div>
              <ul className="admin-ledger-candidate-list">
                {candidates.map((candidate) => {
                  const cid = userId(candidate);
                  const isCurrent = cid === resolvedUserId;
                  const role = getPrimaryRole(candidate);
                  return (
                    <li
                      key={cid}
                      className={`admin-ledger-candidate-item${isCurrent ? " is-selected" : ""}`}
                    >
                      <div className="admin-ledger-candidate-copy">
                        <div className="admin-ledger-candidate-title">
                          <span>{userName(candidate)}</span>
                          <Badge tone={roleTone(role)}>{roleLabel(role)}</Badge>
                          {candidate.status && (
                            <Badge tone={userStatusTone(candidate.status)}>
                              {userStatusLabel(candidate.status)}
                            </Badge>
                          )}
                        </div>
                        <span className="admin-ledger-candidate-meta">
                          {candidate.email}
                          {candidate.username ? ` · @${candidate.username}` : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`button button-small ${isCurrent ? "button-primary" : "button-secondary"}`}
                        onClick={() => void selectUser(candidate)}
                      >
                        {isCurrent ? "Đã chọn" : "Chọn"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {resolvedUserId ? (
            <div className="admin-ledger-selected-box">
              <div className="admin-ledger-selected-top">
                <div className="admin-ledger-selected-user">
                  <strong>{selectedUser ? userName(selectedUser) : "Tài khoản theo mã người dùng"}</strong>
                  <span>
                    {selectedUser
                      ? `${selectedUser.email}${selectedUser.username ? ` · @${selectedUser.username}` : ""}`
                      : "Không có hồ sơ mở rộng từ UserService"}
                  </span>
                </div>
                <div className="admin-ledger-selected-badges">
                  {selectedUser && (
                    <Badge tone={roleTone(getPrimaryRole(selectedUser))}>
                      {roleLabel(getPrimaryRole(selectedUser))}
                    </Badge>
                  )}
                  {selectedUser?.status && (
                    <Badge tone={userStatusTone(selectedUser.status)}>
                      {userStatusLabel(selectedUser.status)}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="admin-ledger-wallet-panel">
                <div className="info-row">
                  <span>Mã người dùng</span>
                  <strong><CopyableId id={resolvedUserId} showFull /></strong>
                </div>

                {walletLoading ? (
                  <div className="info-row">
                    <span>Ví người dùng</span>
                    <strong>Đang tải số dư…</strong>
                  </div>
                ) : walletError ? (
                  <p className="notice" role="alert" style={{ margin: "8px 0" }}>
                    {walletError}
                  </p>
                ) : walletMissing ? (
                  <p className="notice" role="status" style={{ margin: "8px 0" }}>
                    Người dùng này chưa khởi tạo ví. Ví chỉ được tạo khi người dùng truy cập trang Ví lần đầu.
                  </p>
                ) : walletInfo ? (
                  <>
                    <div className="info-row">
                      <span>Mã ví</span>
                      <strong><CopyableId id={walletInfo.walletId} showFull /></strong>
                    </div>
                    <div className="info-row">
                      <span>Trạng thái ví</span>
                      <span>
                        <Badge tone={walletStatusBadge(walletInfo.status).tone}>
                          {walletStatusBadge(walletInfo.status).label}
                        </Badge>
                      </span>
                    </div>
                    <div className="info-row">
                      <span>Tổng số dư hiện tại</span>
                      <strong className="tabular-nums">{formatMoney(walletInfo.balance)}</strong>
                    </div>
                    <div className="info-row">
                      <span>Số dư khả dụng</span>
                      <strong className="tabular-nums">{formatMoney(walletInfo.availableBalance)}</strong>
                    </div>
                    <div className="info-row">
                      <span>Đang tạm khóa</span>
                      <strong className="tabular-nums">{formatMoney(walletInfo.lockedBalance)}</strong>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 16 }}>
              <NoData title="Chưa chọn tài khoản mục tiêu" />
            </div>
          )}
        </Card>

        {/* Column 2: Adjustment Form */}
        <Card className="card-pad">
          <SectionHeading
            title="2. Lập bút toán điều chỉnh"
            hint="Mọi bút toán đều được ghi vào sổ giao dịch và nhật ký kiểm toán."
          />

          {formError && (
            <p className="form-error" role="alert" style={{ marginTop: 10 }}>
              {formError}
            </p>
          )}

          <form className="admin-ledger-form" onSubmit={(event) => void handleReviewAdjustment(event)} noValidate>
            <div className="admin-ledger-field-label">
              <span>Loại bút toán</span>
              <FluidChoiceBar
                ariaLabel="Loại bút toán điều chỉnh"
                mode="tabs"
                value={adjustmentType}
                onChange={(next) => {
                  setAdjustmentType(next);
                  setFormError("");
                }}
                options={[
                  { value: "Credit", label: "Cộng tiền vào ví (+)" },
                  { value: "Debit", label: "Trừ tiền khỏi ví (-)" },
                ]}
              />
            </div>

            <label className="admin-ledger-field-label">
              <span>Số tiền điều chỉnh (₫)</span>
              <input
                className="field tabular-nums"
                type="number"
                min="1"
                step="1"
                inputMode="decimal"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setFormError("");
                }}
                placeholder="Ví dụ: 50000"
              />
              {hasValidPreviewAmount && (
                <span className="admin-ledger-hint" style={{ marginTop: 0 }}>
                  Số tiền đọc được: <strong className="tabular-nums">{formatMoney(parsedAmount)}</strong>
                </span>
              )}
            </label>

            {walletInfo && hasValidPreviewAmount && projectedBalance !== null && (
              <div className="admin-ledger-preview-strip">
                <span>Số dư dự kiến sau bút toán</span>
                <strong
                  className={`tabular-nums ${
                    projectedBalance < 0
                      ? "is-negative"
                      : adjustmentType === "Credit"
                        ? "is-credit"
                        : "is-debit"
                  }`}
                >
                  {formatMoney(walletInfo.balance)} → {formatMoney(projectedBalance)}
                </strong>
              </div>
            )}

            <label className="admin-ledger-field-label">
              <span>Lý do đối soát</span>
              <textarea
                className="textarea-field"
                rows={4}
                maxLength={MAX_REASON_LENGTH}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setFormError("");
                }}
                placeholder="Nhập mã đối soát, mã đơn hàng hoặc căn cứ điều chỉnh (3–500 ký tự)…"
              />
              <span className="admin-ledger-char-count">
                <span>Bắt buộc tối thiểu 3 ký tự</span>
                <span className="tabular-nums">{reason.trim().length} / {MAX_REASON_LENGTH}</span>
              </span>
            </label>

            <div className="admin-ledger-submit-row">
              <button
                className="button button-primary"
                type="submit"
                disabled={busy || searching || walletLoading || walletMissing}
              >
                <Icon name="check" size={16} />
                Xem lại & Thực thi bút toán
              </button>
            </div>
          </form>
        </Card>
      </div>

      <SectionHeading
        title="Bút toán vừa thực hiện"
        hint="Danh sách bút toán điều chỉnh đã ghi thành công trong phiên làm việc này."
      />

      <Card>
        {history.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Loại</th>
                  <th>Mã bút toán</th>
                  <th>Người nhận</th>
                  <th>Mã ví</th>
                  <th className="text-right">Số tiền</th>
                  <th className="text-right">Số dư sau</th>
                  <th>Lý do đối soát</th>
                  <th>Thời điểm</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.adjustmentId}>
                    <td>
                      <Badge tone={item.adjustmentType === "Credit" ? "green" : "amber"}>
                        {item.adjustmentType === "Credit" ? "Cộng tiền" : "Trừ tiền"}
                      </Badge>
                    </td>
                    <td><CopyableId id={item.adjustmentId} /></td>
                    <td>
                      <strong><TruncatedText text={item.targetLabel} label="Người nhận" maxWidth={180} /></strong>
                      {item.targetSubLabel && (
                        <small style={{ display: "block", color: "var(--muted)" }}>
                          <TruncatedText text={item.targetSubLabel} label="Email / Tên đăng nhập" maxWidth={200} />
                        </small>
                      )}
                      <small style={{ display: "block", marginTop: 2 }}>
                        <CopyableId id={item.targetUserId} />
                      </small>
                    </td>
                    <td><CopyableId id={item.walletId} /></td>
                    <td className="text-right tabular-nums">
                      <strong>
                        {item.adjustmentType === "Credit" ? "+" : "-"}
                        {formatMoney(item.amount)}
                      </strong>
                    </td>
                    <td className="text-right tabular-nums">
                      <strong>{formatMoney(item.balanceAfter)}</strong>
                    </td>
                    <td>
                      <TruncatedText text={item.reason} label="Lý do đối soát" maxWidth={220} />
                    </td>
                    <td className="tabular-nums" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                      {formatDateTimeVN(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: 24 }}>
            <NoData title="Chưa có bút toán nào trong phiên này" />
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={pending !== null}
        title="Xác nhận điều chỉnh số dư ví?"
        confirmLabel={pending?.adjustmentType === "Credit" ? "Xác nhận cộng tiền" : "Xác nhận trừ tiền"}
        busy={busy}
        error={submitFailure}
        onConfirm={() => void confirmAdjustment()}
        onClose={() => {
          if (!busy) {
            setPending(null);
            setSubmitFailure(null);
          }
        }}
      >
        {pending && (
          <div className="admin-ledger-wallet-panel" style={{ marginBottom: 12 }}>
            <div className="info-row">
              <span>Người nhận</span>
              <strong>{pending.targetLabel}</strong>
            </div>
            {pending.targetSubLabel && (
              <div className="info-row">
                <span>Email / Username</span>
                <strong>{pending.targetSubLabel}</strong>
              </div>
            )}
            <div className="info-row">
              <span>Loại bút toán</span>
              <Badge tone={pending.adjustmentType === "Credit" ? "green" : "amber"}>
                {pending.adjustmentType === "Credit" ? "Cộng tiền vào ví" : "Trừ tiền khỏi ví"}
              </Badge>
            </div>
            <div className="info-row">
              <span>Số tiền điều chỉnh</span>
              <strong className="tabular-nums">{formatMoney(pending.amount)}</strong>
            </div>
            {pending.currentBalance !== null && pending.projectedBalance !== null && (
              <div className="info-row">
                <span>Số dư dự kiến</span>
                <strong className="tabular-nums">
                  {formatMoney(pending.currentBalance)} → {formatMoney(pending.projectedBalance)}
                </strong>
              </div>
            )}
            <div className="info-row">
              <span>Lý do đối soát</span>
              <strong>{pending.reason}</strong>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}

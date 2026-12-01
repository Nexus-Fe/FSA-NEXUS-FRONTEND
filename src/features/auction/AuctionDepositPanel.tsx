"use client";

import { Notice } from "@/components/ui/Notice";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { ButtonLink, Card } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { walletService } from "@/features/wallet/services/wallet.service";
import type { WalletBalance } from "@/features/wallet/types";
import { describeDepositFailure } from "./auction-outcome";
import { auctionService } from "./services/auction.service";
import type { DepositRequirement, MyAuctionDeposit } from "./types";

type WalletState = {
  data: WalletBalance | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
};

type Props = {
  auctionId: string;
  userId: string;
  requirement: DepositRequirement | null;
  deposit: MyAuctionDeposit | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
  wallet?: WalletState;
};

const depositState = (status: string) => ({
  AUTHORIZED: "Đã giữ cọc. Bạn có thể đặt giá.",
  PENDING: "Đang xác nhận khoản cọc. Hãy kiểm tra lại trước khi đặt giá.",
  FAILED: "Chưa giữ được cọc. Kiểm tra số dư và thử lại.",
  RELEASED: "Khoản cọc đã được mở khóa.",
  CAPTURED: "Khoản cọc đã được tính vào đơn đấu giá.",
}[status.toUpperCase()] ?? "Chưa đặt cọc cho phiên này.");

const DEPOSIT_TIERS = [
  { key: "excellent", label: "Uy tín Rất Tốt", range: "80–100 điểm", ratePercent: 5 },
  { key: "good", label: "Uy tín Khá", range: "60–79 điểm", ratePercent: 10 },
  { key: "average", label: "Uy tín Trung bình", range: "40–59 điểm", ratePercent: 15 },
  { key: "low", label: "Uy tín Thấp / Khách mới", range: "0–39 điểm hoặc chưa có điểm", ratePercent: 20 },
] as const;

type DepositTierKey = (typeof DEPOSIT_TIERS)[number]["key"];

function resolveActiveDepositTierKey(standing: DepositRequirement["buyerStanding"]): DepositTierKey {
  if (standing.isNewUser || standing.reputationScore === null) return "low";
  if (standing.reputationScore >= 80) return "excellent";
  if (standing.reputationScore >= 60) return "good";
  if (standing.reputationScore >= 40) return "average";
  return "low";
}

export function AuctionDepositPanel({ auctionId, userId, requirement, deposit, loading, error, reload, wallet: sharedWallet }: Props) {
  const localWallet = useApiResource(sharedWallet ? null : `auction-wallet:${userId}`, (signal) => walletService.getBalance(signal));
  const wallet = sharedWallet ?? localWallet;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const rateWrapRef = useRef<HTMLDivElement>(null);
  const pendingKey = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [needsTopUp, setNeedsTopUp] = useState(false);
  const amount = requirement?.depositAmount ?? 0;
  const available = wallet.data?.availableBalance;
  const canCreate = Boolean(requirement?.canJoin && amount > 0 && deposit?.canBid !== true && deposit?.status.toUpperCase() !== "PENDING");
  const activeTierKey = requirement ? resolveActiveDepositTierKey(requirement.buyerStanding) : null;
  const hasStreakSurcharge = Boolean(requirement && requirement.buyerStanding.violationStreak >= 2);

  useEffect(() => {
    if (!rateOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rateWrapRef.current && !rateWrapRef.current.contains(event.target as Node)) {
        setRateOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRateOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [rateOpen]);

  async function createDeposit() {
    if (!requirement || busy) return;
    setBusy(true);
    setActionError("");
    setNotice("");
    setNeedsTopUp(false);
    const key = pendingKey.current ?? crypto.randomUUID();
    pendingKey.current = key;
    try {
      await auctionService.createDeposit(auctionId, requirement.policyVersion, amount, key);
      pendingKey.current = null;
      setConfirmOpen(false);
      setNotice("Đã gửi yêu cầu giữ cọc. Hệ thống đang cập nhật quyền đặt giá của bạn.");
      reload();
      wallet.reload();
    } catch (cause) {
      // A refused request locked nothing, so the next try starts fresh. An unknown result keeps the key, so a retry cannot lock twice.
      const failure = describeDepositFailure(cause);
      if (!failure.keepKey) pendingKey.current = null;
      setActionError(failure.message);
      setNeedsTopUp(failure.needsTopUp);
      if (failure.reloadTerms) setConfirmOpen(false);
      reload();
      wallet.reload();
    } finally {
      setBusy(false);
    }
  }

  return <Card className="card-pad auction-deposit-panel" aria-labelledby="auction-deposit-title">
    <div className="auction-deposit-heading"><div><h2 id="auction-deposit-title">Điều kiện tham gia</h2><p>Tiền cọc được giữ trong Ví Nexus khi bạn tham gia phiên.</p></div><strong>{requirement ? formatMoney(amount) : "Đang tải…"}</strong></div>
    {requirement && (
      <div className="auction-deposit-facts">
        <div className="auction-deposit-rate-wrap" ref={rateWrapRef}>
          <span>Tỷ lệ cọc</span>
          <button
            type="button"
            className="auction-deposit-rate-tag"
            aria-expanded={rateOpen}
            aria-controls="auction-deposit-tiers-popover"
            onClick={() => setRateOpen((prev) => !prev)}
          >
            <strong>{requirement.ratePercent}%</strong>
            <Icon name="chevronDown" size={14} className="auction-deposit-rate-chevron" />
          </button>
          {rateOpen && (
            <div
              id="auction-deposit-tiers-popover"
              className="auction-deposit-tiers-popover"
              role="region"
              aria-label="Bảng mức tỷ lệ cọc theo điểm uy tín"
            >
              <div className="auction-deposit-tiers-head">
                <strong>4 mức cọc theo điểm uy tín</strong>
                <p>
                  {requirement.buyerStanding.isNewUser || requirement.buyerStanding.reputationScore === null
                    ? "Tài khoản mới chưa có lịch sử đấu giá — áp dụng mức cơ bản 20%."
                    : `Điểm uy tín hiện tại của bạn: ${requirement.buyerStanding.reputationScore} điểm.`}
                </p>
                {hasStreakSurcharge && (
                  <p className="auction-deposit-tiers-surcharge">
                    Phụ thu +10% do chuỗi bỏ kèo liên tiếp ({requirement.buyerStanding.violationStreak} lần, tối đa 30%).
                  </p>
                )}
                {requirement.minDepositApplied && (
                  <p className="auction-deposit-tiers-note">
                    Đang áp dụng mức cọc tối thiểu 50.000 đ (tỷ lệ quy đổi trên giá khởi điểm).
                  </p>
                )}
              </div>
              <ul className="auction-deposit-tiers-list">
                {DEPOSIT_TIERS.map((tier) => {
                  const isActive = tier.key === activeTierKey;
                  return (
                    <li
                      key={tier.key}
                      className={isActive ? "auction-deposit-tier-row is-active" : "auction-deposit-tier-row"}
                    >
                      <div className="auction-deposit-tier-info">
                        <span className="auction-deposit-tier-name">
                          {tier.label}
                          {isActive && <em className="auction-deposit-tier-badge">Mức của bạn</em>}
                        </span>
                        <small>{tier.range}</small>
                      </div>
                      <strong className="auction-deposit-tier-rate">{tier.ratePercent}%</strong>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
        <div><span>Số dư khả dụng</span><strong>{available === undefined ? "Đang tải…" : formatMoney(available)}</strong></div>
        <div><span>Trạng thái cọc</span><strong>{depositState(deposit?.status ?? "")}</strong></div>
      </div>
    )}
    {(error || wallet.error) && <Notice tone="danger" role="alert">Không tải được điều kiện cọc hoặc số dư ví. Hãy kiểm tra lại.</Notice>}
    {actionError && <Notice tone="danger" role="alert">{actionError}</Notice>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    <div className="action-row">
      {canCreate && <button type="button" className="button button-primary" disabled={busy || loading || available === undefined || available < amount} onClick={() => { setActionError(""); setConfirmOpen(true); }}>Đặt cọc để tham gia</button>}
      {((available !== undefined && available < amount) || needsTopUp) && <ButtonLink href={ROUTES.buyer.topUp} variant="secondary">Nạp tiền vào ví</ButtonLink>}
      <button type="button" className="button button-secondary" onClick={() => { reload(); wallet.reload(); }} disabled={loading || busy}>Kiểm tra lại</button>
    </div>
    <Modal
      open={confirmOpen}
      title="Xác nhận đặt cọc"
      busy={busy}
      panelClassName="auction-deposit-modal"
      onClose={() => setConfirmOpen(false)}
      footer={
        <>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>Quay lại</button>
          <button type="button" className="button button-primary" disabled={busy} onClick={() => void createDeposit()}>{busy ? "Đang giữ cọc…" : "Xác nhận đặt cọc"}</button>
        </>
      }
    >
      <p>Ví Nexus sẽ giữ <strong>{formatMoney(amount)}</strong> cho phiên đấu giá này. Số tiền đang giữ không thể dùng để thanh toán hoặc rút.</p>
      <p>Chính sách phiên bản {requirement?.policyVersion}: nếu vi phạm nghĩa vụ thanh toán, cọc có thể được phân bổ {requirement?.forfeiturePolicy.sellerPercent}% cho người bán và {requirement?.forfeiturePolicy.platformPercent}% cho nền tảng.</p>
      {actionError && <Notice tone="danger" role="alert">{actionError}</Notice>}
    </Modal>
  </Card>;
}

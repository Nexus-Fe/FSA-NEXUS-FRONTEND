"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { auctionService } from "./services/auction.service";
import type { SellerAuctionWorkspace } from "./services/seller-auction.service";
import type { UpdateAuctionRequest } from "./types";
import { parseOptionalAmount, reserveRestrictionText, validateAuctionPrices, validateBidStep } from "./auction-prices";
import "./seller-auction.css";

export function SellerAuctionEditDialog({ workspace, onClose, onSaved, onConflict }: {
  workspace: SellerAuctionWorkspace;
  onClose: () => void;
  onSaved: () => void;
  onConflict: () => void;
}) {
  const { detail, reservePriceAmount } = workspace;
  const reserveStatus = useApiResource("seller-reserve-status-editor", auctionService.sellerReserveStatus);
  const [start, setStart] = useState(String(detail.startPriceAmount));
  const [step, setStep] = useState(String(detail.bidStepAmount));
  const [reputation, setReputation] = useState(String(detail.minReputationToBid ?? 0));
  const [reserve, setReserve] = useState(reservePriceAmount?.toString() ?? "");
  const [buyNow, setBuyNow] = useState(detail.buyNowPriceAmount?.toString() ?? "");
  const [pending, setPending] = useState<UpdateAuctionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState("");
  const [error, setError] = useState<unknown>(null);

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const startPriceAmount = Number(start);
    const bidStepAmount = Number(step);
    const minReputationToBid = Number(reputation);
    const nextReserve = parseOptionalAmount(reserve) ?? reservePriceAmount;
    const nextBuyNow = parseOptionalAmount(buyNow) ?? detail.buyNowPriceAmount;
    const invalidPrice = validateAuctionPrices({ start: startPriceAmount, reserve: nextReserve, buyNow: nextBuyNow });
    if (invalidPrice) return setValidation(invalidPrice);
    if (!step.trim()) return setValidation("Vui lòng nhập bước giá.");
    const invalidStep = validateBidStep(bidStepAmount);
    if (invalidStep) return setValidation(invalidStep);
    if (!reputation.trim() || !Number.isInteger(minReputationToBid) || minReputationToBid < 0 || minReputationToBid > 100) {
      return setValidation("Uy tín tối thiểu phải là số nguyên từ 0 đến 100.");
    }
    const request: UpdateAuctionRequest = {};
    if (startPriceAmount !== detail.startPriceAmount) request.startPriceAmount = startPriceAmount;
    if (bidStepAmount !== detail.bidStepAmount) request.bidStepAmount = bidStepAmount;
    if (minReputationToBid !== (detail.minReputationToBid ?? 0)) request.minReputationToBid = minReputationToBid;
    if (!reserveStatus.data?.isReserveRestricted && nextReserve != null && nextReserve !== reservePriceAmount) request.reservePriceAmount = nextReserve;
    if (nextBuyNow != null && nextBuyNow !== detail.buyNowPriceAmount) request.buyNowPriceAmount = nextBuyNow;
    if (Object.keys(request).length === 0) return setValidation("Bạn chưa thay đổi thông số nào.");
    setValidation("");
    setError(null);
    setPending(request);
  }

  async function save() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await auctionService.update(detail.auctionId, pending);
      onSaved();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) onConflict();
      else setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Modal open={!pending} title="Chỉnh sửa phiên đấu giá" onClose={onClose}>
      <form className="auth-fields" onSubmit={prepare}>
        <label className="field-wrap">Giá khởi điểm<input className="field" type="number" min="0" step="0.01" required value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label className="field-wrap">Bước giá<input className="field" type="number" min="1000" step="1000" required value={step} onChange={(event) => setStep(event.target.value)} /><small>Nhập bội số của 1.000đ.</small></label>
        <label className="field-wrap">Uy tín tối thiểu để đặt giá<input className="field" type="number" min="0" max="100" step="1" required value={reputation} onChange={(event) => setReputation(event.target.value)} /></label>
        <label className="field-wrap">Giá sàn<input className="field" type="number" min="0" step="0.01" value={reserve} disabled={reserveStatus.data?.isReserveRestricted} onChange={(event) => setReserve(event.target.value)} />
          <small>{reserveStatus.data?.isReserveRestricted ? reserveRestrictionText(reserveStatus.data.reserveRestrictedUntil) : "Để trống để giữ giá sàn hiện tại."}</small>
        </label>
        <label className="field-wrap">Giá mua ngay<input className="field" type="number" min="0" step="0.01" value={buyNow} onChange={(event) => setBuyNow(event.target.value)} /><small>Để trống để giữ giá mua ngay hiện tại.</small></label>
        {validation && <Notice tone="danger" role="alert">{validation}</Notice>}
        <div className="voucher-dialog-actions seller-auction-dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Hủy</button>
          <button type="submit" className="button button-primary">Lưu thay đổi</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(pending)} title="Lưu thông số phiên đấu giá?" confirmLabel="Xác nhận lưu"
      cancelLabel="Quay lại" busy={busy} error={error} onClose={() => setPending(null)} onConfirm={() => void save()}>
      <p>Thông số mới sẽ được áp dụng cho phiên đang chờ staff duyệt.</p>
    </ConfirmDialog>
  </>;
}

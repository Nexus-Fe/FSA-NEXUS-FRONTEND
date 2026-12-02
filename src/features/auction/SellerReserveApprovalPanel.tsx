"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Notice } from "@/components/ui/Notice";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { formatDateTimeVN } from "@/lib/date-time";
import { declineConsequence, describeReserveAnswer, describeReserveApprovalFailure } from "./reserve-approval";
import { auctionService } from "./services/auction.service";
import "./seller-auction.css";

/** Shown to the seller when an ended auction's top bid may be under the reserve price: accept the sale or decline it. The server has the last word. */
export function SellerReserveApprovalPanel({ auctionId, deadline, runnerUpPrice, onAnswered }: { auctionId: string; deadline?: string | null; runnerUpPrice?: number | null; onAnswered: () => void }) {
  const runnerUpSale = runnerUpPrice != null;
  const status = useApiResource("seller-reserve-status", (signal) => auctionService.sellerReserveStatus(signal));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmDecline, setConfirmDecline] = useState(false);

  async function answer(accept: boolean) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = accept ? await auctionService.acceptBelowReserve(auctionId) : await auctionService.declineBelowReserve(auctionId);
      setMessage(accept && runnerUpSale ? "Hệ thống sẽ gửi lời mời cho người về nhì xác nhận nhận đơn." : describeReserveAnswer(accept, response));
      setConfirmDecline(false);
      status.reload();
      onAnswered();
    } catch (cause) {
      setError(describeReserveApprovalFailure(cause));
      status.reload();
      onAnswered();
    } finally {
      setBusy(false);
    }
  }

  return <Card className="card-pad seller-auction-card">
    <h2>{runnerUpSale ? "Giá của người về nhì thấp hơn giá sàn" : "Giá cao nhất thấp hơn giá sàn"}</h2>
    {runnerUpSale
      ? <p>Người thắng đã không hoàn tất thanh toán. Nếu bạn đồng ý bán với giá <strong>{formatMoney(runnerUpPrice)}</strong>, hệ thống sẽ hỏi người về nhì có muốn nhận đơn. Nếu từ chối hoặc quá hạn, phiên sẽ kết thúc và người về nhì được hoàn cọc.</p>
      : <p>Nếu phiên kết thúc với giá thấp hơn giá sàn, bạn có 12 giờ kể từ khi phiên kết thúc để đồng ý bán hoặc từ chối. Quá hạn, hệ thống sẽ tự xử lý phiên.</p>}
    {deadline && <p><strong>Hạn phản hồi: {formatDateTimeVN(deadline)}</strong></p>}
    {status.data && <p className="status-note">Bạn đã từ chối {status.data.consecutiveDeclineCount} lần liên tiếp.{status.data.isReserveRestricted ? " Quyền đặt giá sàn đang bị khóa." : ""}</p>}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {message && <Notice tone="success" role="status">{message}</Notice>}
    <div className="action-row">
      <button type="button" className="button button-primary" disabled={busy} onClick={() => void answer(true)}>Đồng ý bán</button>
      <button type="button" className="button button-danger" disabled={busy} onClick={() => setConfirmDecline(true)}>Từ chối</button>
    </div>
    <ConfirmDialog open={confirmDecline} title="Từ chối bán dưới giá sàn?" confirmLabel="Xác nhận từ chối" cancelLabel="Quay lại" tone="danger" busy={busy} onConfirm={() => void answer(false)} onClose={() => setConfirmDecline(false)}>
      <p>{declineConsequence(status.data?.consecutiveDeclineCount)}</p>
    </ConfirmDialog>
  </Card>;
}

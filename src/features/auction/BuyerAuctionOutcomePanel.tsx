"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { ButtonLink } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { type AuctionOutcome } from "./auction-outcome";
import { auctionOrderService } from "./services/auction-order.service";
import { auctionService } from "./services/auction.service";
import type { AuctionResult } from "./types";
import "./buyer-auction-outcome.css";

type Action = "accept" | "decline" | "cancel";
const time = (value: string) => formatDateTimeVN(value);

export function BuyerAuctionOutcomePanel({ result, outcome, now, reload, paymentPage = false, orderClosed = false, showHeading = true, onAccepted }: {
  result: AuctionResult;
  outcome: AuctionOutcome;
  now: number;
  reload: () => void;
  paymentPage?: boolean;
  orderClosed?: boolean;
  showHeading?: boolean;
  onAccepted?: () => void;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const offerKeys = useRef(new Map<string, string>());
  const [confirm, setConfirm] = useState<"cancel" | "decline" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelledOrderId, setCancelledOrderId] = useState<string | null>(null);
  const auctionId = result.auctionId;
  const offer = outcome.hasOffer ? result.secondChance : null;
  const deadline = offer?.respondBy ?? (outcome.won ? result.paymentDeadlineAt : null);
  const beforeDeadline = !deadline || !now || Date.parse(deadline) > now;
  const awaitingPayment = outcome.won && !orderClosed && cancelledOrderId !== result.orderId &&
    ["AWAITING_WINNER_PAYMENT", "AWAITING_RUNNER_UP_PAYMENT"].includes(result.phase);
  const canPay = awaitingPayment && beforeDeadline && Boolean(result.orderId);
  const canCancel = awaitingPayment && beforeDeadline && Boolean(result.orderId);
  const canRespond = Boolean(offer?.offerId && offer.offerPrice != null && beforeDeadline);
  const hasWon = outcome.won && Boolean(result.orderId);
  const price = outcome.runnerUp ? result.secondChance?.offerPrice ?? null : result.finalPriceAmount;
  const heldDeposit = result.myDeposit?.status.toUpperCase() === "AUTHORIZED" ? result.myDeposit.amount : null;
  const estimatedBalance = offer && price != null && heldDeposit != null ? Math.max(0, price - heldDeposit) : null;

  async function respond(action: Action) {
    if (inFlight.current || (action === "cancel" && !result.orderId)) return;
    inFlight.current = true;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (action === "cancel") {
        const orderId = result.orderId!;
        await auctionOrderService.cancel(orderId, "Người mua từ chối mua đơn đấu giá trước khi thanh toán.");
        setCancelledOrderId(orderId);
        setNotice("Đã hủy đơn. Hệ thống sẽ cập nhật quyền mua và mời người xếp sau nếu đủ điều kiện.");
      } else {
        const current = await auctionService.mySecondChance(auctionId);
        if (current.offerId !== offer?.offerId || current.offerPrice !== offer.offerPrice ||
            current.status.toUpperCase() !== "OFFERED" || !(Date.parse(current.respondBy) > Date.now())) {
          throw new Error("Lời mời đã thay đổi hoặc hết hạn.");
        }
        const keyId = `${current.offerId}:${action}`;
        const key = offerKeys.current.get(keyId) ?? crypto.randomUUID();
        offerKeys.current.set(keyId, key);
        if (action === "accept") {
          await auctionService.acceptOffer(auctionId, current.offerPrice, key);
          onAccepted?.();
          router.push(ROUTES.buyer.auctionPayment(auctionId));
        } else {
          await auctionService.declineOffer(auctionId, key);
          setNotice("Bạn đã từ chối lời mời. Hệ thống sẽ hoàn lại cọc.");
        }
        offerKeys.current.delete(keyId);
      }
      setConfirm(null);
    } catch (cause) {
      setError(formatError(describeError(cause, { operation: "write" })));
    } finally {
      inFlight.current = false;
      setBusy(false);
      reload();
    }
  }

  return <div className="buyer-auction-outcome" data-outcome={outcome.runnerUp ? "runner-up" : hasWon ? "winner" : "loser"}>
    {showHeading && <div className="buyer-auction-outcome-heading">
      <span className="buyer-auction-outcome-icon"><Icon name={hasWon || outcome.runnerUp ? "trophy" : "flag"} size={30} /></span>
      <div>
        <h2>{orderClosed ? "Quyền thanh toán đã kết thúc" : outcome.title}</h2>
      </div>
    </div>}
    {outcome.nextStep && <p>{outcome.nextStep}</p>}
    {hasWon && awaitingPayment && <p>Kiểm tra đơn và hoàn tất thanh toán trước hạn để giữ quyền mua.</p>}
    <dl className="buyer-auction-outcome-facts">
      <div><dt>{outcome.runnerUp ? "Giá bạn đã đặt" : "Giá chốt"}</dt><dd>{formatMoney(price)}</dd></div>
      {estimatedBalance != null && <div><dt>Còn cần thanh toán sau khi trừ cọc (chưa gồm phí giao hàng)</dt><dd>{formatMoney(estimatedBalance)}</dd></div>}
      {deadline && <div><dt>{offer ? "Hạn phản hồi" : "Hạn thanh toán"}</dt><dd>{time(deadline)}</dd></div>}
    </dl>
    {!beforeDeadline && (offer || awaitingPayment) && <p role="status">Đã hết hạn. Hệ thống đang cập nhật kết quả.</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {confirm ? <div className="buyer-auction-outcome-confirm">
      <p>{confirm === "cancel"
        ? "Nếu từ chối quyền mua, bạn có thể mất cọc và bị ghi nhận vi phạm thanh toán theo quy định phiên."
        : "Cọc của bạn sẽ được hoàn lại. Bạn không thể đổi lại lựa chọn này."}</p>
      <div className="action-row">
        <button type="button" className="button button-primary" disabled={busy || !(confirm === "cancel" ? canCancel : canRespond)} onClick={() => void respond(confirm)}>
          {busy ? "Đang xử lý…" : "Xác nhận từ chối"}
        </button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirm(null)}>Quay lại</button>
      </div>
    </div> : <div className="action-row">
      {canPay && !paymentPage && <ButtonLink href={ROUTES.buyer.auctionPayment(auctionId)}>Chấp nhận và thanh toán</ButtonLink>}
      {canCancel && <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirm("cancel")}>Từ chối quyền mua</button>}
      {canRespond && <>
        <button type="button" className="button button-primary" disabled={busy} onClick={() => void respond("accept")}>{busy ? "Đang xử lý…" : "Chấp nhận đơn"}</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirm("decline")}>Từ chối lời mời</button>
      </>}
    </div>}
  </div>;
}

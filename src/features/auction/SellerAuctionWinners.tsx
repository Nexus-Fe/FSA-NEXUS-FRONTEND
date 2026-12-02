"use client";

import { useState } from "react";
import { Badge, ButtonLink, Card, NoData } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { sellerOrderStatusTone } from "@/features/seller/seller-order-rules";
import { AUCTION_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import { formatMoney } from "@/lib/presentation";
import { dateText } from "./AuctionPages";
import { AuctionOrderAmounts } from "./SellerAuctionOrderDetail";
import { DepositLabel, SellerAuctionBidHistory } from "./SellerAuctionBids";
import { SellerReserveApprovalPanel } from "./SellerReserveApprovalPanel";
import { mayAnswerBelowReserve } from "./reserve-approval";
import { auctionOrderService, type AuctionOrderSummary } from "./services/auction-order.service";
import { sellerAuctionService, type SellerAuctionWorkspace } from "./services/seller-auction.service";
import type { AuctionResult } from "./types";

type ResultEntry = {
  key: string;
  bidKey?: string | null;
  name?: string | null;
  amount: number;
  label: string;
  orderStatus?: string;
  wonAt?: string | null;
  deadline?: string | null;
  paidAt?: string | null;
  failedAt?: string | null;
  orderId?: string | null;
  reason?: string | null;
};

function fromOrder(order: AuctionOrderSummary, determinedAt?: string | null): ResultEntry {
  return {
    key: order.id,
    orderStatus: order.paymentFailed ? "PaymentFailed" : order.status,
    bidKey: order.winningBidId,
    amount: order.winningAmount,
    label: order.paymentFailed ? "Thanh toán thất bại" : order.status.toLowerCase() === "refunded" ? "Đã hoàn tiền" :
      order.paidAt ? "Đã thanh toán" : "Chờ thanh toán",
    wonAt: determinedAt ?? order.createdAt,
    deadline: order.paymentDeadlineAt,
    paidAt: order.paidAt,
    failedAt: order.paymentFailed ? order.cancelledAt : null,
    reason: order.cancellationReason === "PaymentTimeout"
      ? "Người mua không thanh toán trước hạn."
      : order.cancellationReason === "Buyer declined auction purchase before payment."
        ? "Người mua đã từ chối nhận đơn trước khi thanh toán."
        : null,
    orderId: order.paidAt ? order.id : null,
  };
}

export function SellerAuctionWinners({ workspace, result, orders, onChanged }: {
  workspace: SellerAuctionWorkspace;
  result?: AuctionResult | null;
  orders: AuctionOrderSummary[];
  onChanged: () => void;
}) {
  const [view, setView] = useState("winner");
  const failed = orders.filter((order) => order.paymentFailed).map((order) => fromOrder(order,
    order.orderSource === "SecondChance" ? workspace.secondChance?.respondedAt : workspace.detail.endedAt));
  const offer = workspace.secondChance;
  const offerStatus = offer?.status.toLowerCase();
  const current = orders.find((entry) => !entry.paymentFailed && (entry.paidAt || !["cancelled", "refunded"].includes(entry.status.toLowerCase())));
  let winner: ResultEntry | null = current ? fromOrder(current,
    current.orderSource === "SecondChance" ? offer?.respondedAt : result?.determinedAt ?? workspace.detail.endedAt) : null;

  if (offer && offerStatus === "pending") {
    winner = { key: offer.bidKey, bidKey: offer.bidKey, amount: offer.amount, label: "Chờ người kế tiếp nhận lời",
      wonAt: offer.offeredAt, deadline: offer.expiresAt };
  } else if (!winner && result?.hasWinner && result.finalPriceAmount != null &&
      !failed.some((entry) => entry.bidKey && entry.bidKey === result.winningBidId)) {
    winner = { key: result.winningBidId ?? "winner", bidKey: result.winningBidId,
      name: result.winnerDisplayName, amount: result.finalPriceAmount,
      label: result.phase === "WINNER_PAID_AWAITING_SELLER" || result.phase === "SETTLED" ? "Đã thanh toán" :
        result.settlement?.awaitingSellerApproval ? "Chờ seller xác nhận giá" : "Chờ thanh toán",
      wonAt: result.determinedAt, deadline: result.paymentDeadlineAt, paidAt: result.paidAt,
      orderId: result.phase === "WINNER_PAID_AWAITING_SELLER" || result.phase === "SETTLED" ? result.orderId : null };
  }

  if (offer && (offerStatus === "declined" || offerStatus === "expired")) {
    failed.push({ key: offer.bidKey, bidKey: offer.bidKey, amount: offer.amount,
      orderStatus: "Failed",
      label: offerStatus === "expired" ? "Lời mời hết hạn" : "Đã từ chối lời mời", wonAt: offer.offeredAt,
      deadline: offer.expiresAt, failedAt: offer.respondedAt, reason: offer.responseReason });
  }

  const entries = view === "failed" ? failed : winner ? [winner] : [];
  return <div className="page-stack">
    <FluidChoiceBar mode="filter" ariaLabel="Kết quả thanh toán"
      options={[{ value: "winner", label: "Người thắng" }, { value: "failed", label: "Thanh toán thất bại" }]}
      value={view} onChange={setView} />
    {view === "winner" && result && mayAnswerBelowReserve(result) &&
      <SellerReserveApprovalPanel auctionId={workspace.detail.auctionId} deadline={result.settlement?.sellerApprovalDeadlineAt} runnerUpPrice={result.secondChance?.status === "ApprovalPending" ? result.secondChance.offerPrice : null} onAnswered={onChanged} />}
    {entries.length ? entries.map((entry) => <ResultCard key={entry.key} auctionId={workspace.detail.auctionId}
      entry={entry} />)
      : <NoData title={view === "failed" ? "Chưa có lần thanh toán thất bại" : "Chưa có người thắng"} />}
  </div>;
}

function ResultCard({ auctionId, entry }: { auctionId: string; entry: ResultEntry }) {
  const [showBids, setShowBids] = useState(false);
  const participant = useApiResource(entry.bidKey ? `seller-auction-person:${auctionId}:${entry.bidKey}` : null,
    (signal) => sellerAuctionService.participants(auctionId, 1, signal, entry.bidKey ?? undefined));
  const order = useApiResource(entry.orderId ? `seller-auction-order:${entry.orderId}` : null,
    (signal) => auctionOrderService.detail(entry.orderId ?? "", signal));
  const bidder = participant.data?.items[0];
  const name = bidder?.displayName ?? entry.name ?? "Ẩn danh";
  const status = order.data?.status ?? entry.orderStatus;
  const label = order.data?.status ? statusLabel(AUCTION_ORDER_STATUS, order.data.status) : entry.label;
  return <>
    <Card className="card-pad seller-auction-result-card">
      <div className="action-row"><h2>{name}</h2><Badge tone={sellerOrderStatusTone(status ?? "Pending")}>{label}</Badge>
        {bidder && <Badge tone="slate">Hạng {bidder.rank}</Badge>}</div>
      <div className="info-row"><span>Giá đặt</span><strong>{formatMoney(entry.amount)}</strong></div>
      <div className="info-row"><span>Uy tín hiện tại</span><strong>{bidder?.reputation ?? "—"}</strong></div>
      <div className="info-row"><span>Cọc của phiên</span><strong><DepositLabel bidder={bidder} /></strong></div>
      <div className="info-row"><span>Lượt đặt hợp lệ</span><strong>{bidder?.bidCount ?? "—"}</strong></div>
      <div className="info-row"><span>{entry.label.includes("lời") || entry.label.includes("mời") ? "Gửi lời mời" : "Xác định người thắng"}</span><strong>{dateText(entry.wonAt)}</strong></div>
      <div className="info-row"><span>{entry.label.includes("lời") || entry.label.includes("mời") ? "Hạn trả lời" : "Hạn thanh toán"}</span><strong>{dateText(entry.deadline)}</strong></div>
      {entry.paidAt && <div className="info-row"><span>Thanh toán lúc</span><strong>{dateText(entry.paidAt)}</strong></div>}
      {entry.failedAt && <div className="info-row"><span>Kết thúc lúc</span><strong>{dateText(entry.failedAt)}</strong></div>}
      {entry.reason && <p>{entry.reason}</p>}
      {participant.error && <ErrorState cause={participant.error} onRetry={participant.reload} />}
      {entry.bidKey && <button type="button" className="button button-secondary button-small"
        aria-expanded={showBids} onClick={() => setShowBids(!showBids)}>{showBids ? "Thu gọn" : "Xem thêm"}</button>}
      {showBids && entry.bidKey && <SellerAuctionBidHistory auctionId={auctionId} filter={{ bidKey: entry.bidKey, displayName: name }} />}
    </Card>
    {order.error && <ErrorState cause={order.error} onRetry={order.reload} />}
    {order.loading && !order.data && <LoadingState label="Đang tải thông tin đơn…" />}
    {order.data && <Card className="card-pad">
      <h2>Đơn đấu giá {order.data.orderNo}</h2>
      <AuctionOrderAmounts order={order.data} />
      <ButtonLink href={ROUTES.seller.auctionOrder(order.data.id)} variant="secondary">Xem đơn đấu giá</ButtonLink>
    </Card>}
  </>;
}

"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BackendImage } from "@/components/ui/BackendImage";
import { Badge, ButtonLink, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { AUCTION_ORDER_STATUS, AUCTION_SETTLEMENT_STATUS, statusLabel as enumStatusLabel } from "@/lib/status-labels";
import { AuctionOrderSellerActions } from "./AuctionOrderSellerActions";
import { auctionStatusTone, dateText, normalizeAuctionStatus, statusLabel } from "./AuctionPages";
import { offerStatusLabel, phaseLabel } from "./auction-outcome";
import { refreshIntervalMs } from "./realtime-rules";
import { mayAnswerBelowReserve } from "./reserve-approval";
import { DepositLabel, SellerAuctionBidHistory } from "./SellerAuctionBids";
import { AuctionOrderAmounts } from "./SellerAuctionOrderDetail";
import { SellerReserveApprovalPanel } from "./SellerReserveApprovalPanel";
import { auctionOrderService } from "./services/auction-order.service";
import { auctionService } from "./services/auction.service";
import { sellerAuctionService } from "./services/seller-auction.service";
import { useAuctionRealtime } from "./use-auction-realtime";
import { isAuctionId } from "./validation";
import "./seller-auction.css";

function orderStatusTone(status: string): "sky" | "green" | "amber" | "slate" | "red" {
  const key = status.replace(/[^a-z]/gi, "").toUpperCase();
  if (key === "COMPLETED" || key === "DELIVERED") return "green";
  if (key === "CANCELLED" || key === "CANCELED" || key === "EXPIRED" || key === "REFUNDED") return "red";
  if (key === "PENDINGPAYMENT" || key === "AWAITINGPAYMENT" || key === "PENDING" || key === "RETURNING" || key === "RETURNED") return "amber";
  if (key === "PAID" || key === "CONFIRMED" || key === "SELLERACCEPTED" || key === "SHIPPING" || key === "SHIPPED") return "sky";
  return "slate";
}

function settlementTone(status: string): "sky" | "green" | "amber" | "slate" | "red" {
  const key = status.replace(/[^a-z]/gi, "").toUpperCase();
  if (key === "PAID") return "green";
  if (key === "FAILED" || key === "EXPIRED" || key === "CANCELLED") return "red";
  if (key === "PENDINGPAYMENT" || key === "AWAITINGSELLERAPPROVAL") return "amber";
  return "slate";
}

export function SellerAuctionResultScreen() {
  const id = String(useParams<{ id: string }>().id ?? "");
  const validId = isAuctionId(id);
  const [showWinnerBids, setShowWinnerBids] = useState(false);
  const [closingSecondChance, setClosingSecondChance] = useState(false);
  const [confirmSecondChance, setConfirmSecondChance] = useState(false);
  const [closeError, setCloseError] = useState<Error | null>(null);

  const resource = useApiResource(
    validId ? `seller-result:${id}` : null,
    (signal) => auctionService.result(id, signal).then((response) => response.data),
  );
  const workspace = useApiResource(
    validId ? `seller-auction-workspace:${id}` : null,
    (signal) => sellerAuctionService.detail(id, signal),
  );
  const orders = useApiResource(
    validId ? `seller-auction-result-orders:${id}` : null,
    (signal) => auctionOrderService.sellerList(1, signal, { auctionId: id }),
  );

  const result = resource.data;
  const detail = workspace.data?.detail;
  const winningBidKey = result?.winningBidId ?? workspace.data?.secondChance?.bidKey ?? null;

  const winnerParticipant = useApiResource(
    validId && winningBidKey ? `seller-auction-person:${id}:${winningBidKey}` : null,
    (signal) => sellerAuctionService.participants(id, 1, signal, winningBidKey ?? undefined),
  );

  const orderItems = orders.data?.items ?? [];
  const activeOrderFromList =
    orderItems.find((entry) => !entry.paymentFailed && (entry.paidAt || !["cancelled", "canceled", "refunded", "expired"].includes(entry.status.toLowerCase()))) ??
    orderItems[0] ??
    null;
  const activeOrderId = result?.orderId ?? activeOrderFromList?.id ?? null;

  const orderDetail = useApiResource(
    validId && activeOrderId ? `seller-auction-order:${activeOrderId}` : null,
    (signal) => auctionOrderService.detail(activeOrderId ?? "", signal),
  );

  const reloadResult = resource.reload;
  const reloadWorkspace = workspace.reload;
  const reloadOrders = orders.reload;
  const reloadWinner = winnerParticipant.reload;
  const reloadOrderDetail = orderDetail.reload;

  const reloadAll = useCallback(() => {
    reloadResult();
    reloadWorkspace();
    reloadOrders();
    reloadWinner();
    reloadOrderDetail();
  }, [reloadResult, reloadWorkspace, reloadOrders, reloadWinner, reloadOrderDetail]);

  const realtime = useAuctionRealtime(validId ? id : null, {
    onBid: reloadAll,
    onStatusChanged: reloadAll,
    onCancelled: reloadAll,
  });
  const liveConnected = realtime === "connected";
  useEffect(() => {
    if (!validId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reloadAll();
    }, refreshIntervalMs(liveConnected));
    return () => window.clearInterval(timer);
  }, [validId, liveConnected, reloadAll]);

  async function closeSecondChance() {
    if (closingSecondChance) return;
    setClosingSecondChance(true);
    setCloseError(null);
    try {
      await auctionService.declineOffer(id, crypto.randomUUID());
      setConfirmSecondChance(false);
      reloadAll();
    } catch (error) {
      setCloseError(error instanceof Error ? error : new Error("Chưa thể tắt chuyển lượt."));
    } finally {
      setClosingSecondChance(false);
    }
  }

  if (!validId) return <NoData title="Mã phiên đấu giá không hợp lệ" />;

  const statusValue = result?.status ?? detail?.status ?? "";
  const normalizedStatus = normalizeAuctionStatus(statusValue);
  const bidder = winnerParticipant.data?.items[0];
  const winnerName = bidder?.displayName ?? result?.winnerDisplayName ?? result?.winnerId ?? "Ẩn danh";
  const failedOrders = orderItems.filter((entry) => entry.paymentFailed && entry.id !== activeOrderId);

  return (
    <div className="auction-surface page-stack">
      <PageHeading
        title={detail?.productName ? `Kết quả: ${detail.productName}` : "Kết quả phiên đấu giá"}
        description={`Mã phiên ${id}`}
        action={
          <div className="action-row">
            <ButtonLink href={ROUTES.seller.auction(id)} variant="secondary">Về chi tiết phiên</ButtonLink>
            <ButtonLink href={ROUTES.seller.auctions} variant="secondary">Danh sách phiên</ButtonLink>
            <button type="button" className="button button-secondary" onClick={reloadAll}>Tải lại</button>
          </div>
        }
      />
      {result?.secondChance?.status === "WaitingForWinner" && result.phase === "AWAITING_WINNER_PAYMENT" && <Card className="card-pad">
        {confirmSecondChance ? <>
          <p>Nếu người thắng không thanh toán, phiên sẽ kết thúc. Người về nhì được báo ngay và được hoàn cọc.</p>
          <div className="action-row">
            <button type="button" className="button button-primary" disabled={closingSecondChance} onClick={() => void closeSecondChance()}>Xác nhận tắt chuyển lượt</button>
            <button type="button" className="button button-secondary" disabled={closingSecondChance} onClick={() => setConfirmSecondChance(false)}>Quay lại</button>
          </div>
        </> : <button type="button" className="button button-secondary" onClick={() => setConfirmSecondChance(true)}>Kết thúc phiên nếu người thắng bỏ lượt</button>}
        {closeError && <ErrorState cause={closeError} />}
      </Card>}
      {result?.secondChance?.status === "SellerClosed" && <p role="status">Đã tắt chuyển lượt cho người về nhì.</p>}


      {resource.error && <ErrorState cause={resource.error} onRetry={resource.reload} />}
      {workspace.error && <ErrorState cause={workspace.error} onRetry={workspace.reload} />}

      {resource.loading && !result ? (
        <LoadingState label="Đang tải kết quả phiên đấu giá…" />
      ) : result ? (
        <div className="seller-auction-detail-grid">
          <div className="page-stack">
            <Card className="card-pad">
              <div className="action-row seller-auction-badges">
                <Badge tone={auctionStatusTone(statusValue)}>{statusLabel(statusValue)}</Badge>
                <Badge tone="sky">{phaseLabel(result.phase)}</Badge>
              </div>
              <h2>{result.hasWinner ? "Đã xác định người thắng" : "Chưa có người thắng"}</h2>
              <div className="info-row"><span>Giá cuối</span><strong className="tabular-nums">{formatMoney(result.finalPriceAmount)}</strong></div>
              <div className="info-row"><span>Thời điểm xác định</span><strong>{dateText(result.determinedAt)}</strong></div>
              {result.paymentDeadlineAt && (
                <div className="info-row"><span>Hạn thanh toán</span><strong>{dateText(result.paymentDeadlineAt)}</strong></div>
              )}
              {result.settlement && (
                <>
                  <div className="info-row">
                    <span>Trạng thái quyết toán</span>
                    <Badge tone={settlementTone(result.settlement.settlementStatus)}>
                      {enumStatusLabel(AUCTION_SETTLEMENT_STATUS, result.settlement.settlementStatus)}
                    </Badge>
                  </div>
                  <div className="info-row"><span>Tiền cọc áp dụng</span><strong className="tabular-nums">{formatMoney(result.settlement.depositAmount)}</strong></div>
                  <div className="info-row"><span>Số tiền cần thanh toán thêm</span><strong className="tabular-nums">{formatMoney(result.settlement.remainingAmount)}</strong></div>
                </>
              )}
              {result.secondChance && (
                <>
                  <div className="info-row"><span>Lời mời người kế tiếp</span><Badge tone="sky">{offerStatusLabel(result.secondChance.status)}</Badge></div>
                  {result.secondChance.offerPrice != null && (
                    <div className="info-row"><span>Giá mời mua thay</span><strong className="tabular-nums">{formatMoney(result.secondChance.offerPrice)}</strong></div>
                  )}
                  {result.secondChance.respondBy && (
                    <div className="info-row"><span>Hạn phản hồi lời mời</span><strong>{dateText(result.secondChance.respondBy)}</strong></div>
                  )}
                </>
              )}
              {!result.hasWinner && normalizedStatus === "FAILED" && (
                <div className="action-row">
                  <ButtonLink href={ROUTES.seller.recreateAuction(id)}>Tạo lại phiên</ButtonLink>
                </div>
              )}
            </Card>

            {mayAnswerBelowReserve(result) && (
              <SellerReserveApprovalPanel
                auctionId={id}
                deadline={result.settlement?.sellerApprovalDeadlineAt} runnerUpPrice={result.secondChance?.status === "ApprovalPending" ? result.secondChance.offerPrice : null}
                onAnswered={reloadAll}
              />
            )}

            {(result.hasWinner || bidder) && (
              <Card className="card-pad seller-auction-result-card">
                <div className="action-row seller-auction-card-head">
                  <h2>Thông tin người thắng</h2>
                  {bidder && <Badge tone="green">Hạng {bidder.rank}</Badge>}
                </div>
                <div className="info-row"><span>Người thắng</span><strong>{winnerName}</strong></div>
                <div className="info-row"><span>Giá trúng</span><strong className="tabular-nums">{formatMoney(result.winningAmount ?? result.finalPriceAmount)}</strong></div>
                <div className="info-row"><span>Uy tín hiện tại</span><strong>{bidder?.reputation ?? "—"}</strong></div>
                <div className="info-row"><span>Số lượt đặt hợp lệ</span><strong>{bidder?.bidCount ?? "—"}</strong></div>
                <div className="info-row"><span>Cọc của phiên</span><strong><DepositLabel bidder={bidder} /></strong></div>
                {winnerParticipant.error && <ErrorState cause={winnerParticipant.error} onRetry={winnerParticipant.reload} />}
                {winningBidKey && (
                  <div className="action-row">
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      aria-expanded={showWinnerBids}
                      onClick={() => setShowWinnerBids((prev) => !prev)}
                    >
                      {showWinnerBids ? "Thu gọn lượt đặt" : "Xem các lượt đặt của người thắng"}
                    </button>
                  </div>
                )}
                {showWinnerBids && winningBidKey && (
                  <div className="seller-auction-winner-bids">
                    <SellerAuctionBidHistory auctionId={id} filter={{ bidKey: winningBidKey, displayName: winnerName }} />
                  </div>
                )}
              </Card>
            )}

            {orders.error && <ErrorState cause={orders.error} onRetry={orders.reload} />}

            {activeOrderId && (
              <Card className="card-pad">
                <div className="action-row seller-auction-card-head">
                  <h2>Đơn hàng của người thắng</h2>
                  {orderDetail.data && (
                    <Badge tone={orderStatusTone(orderDetail.data.status)}>
                      {enumStatusLabel(AUCTION_ORDER_STATUS, orderDetail.data.status)}
                    </Badge>
                  )}
                </div>

                {orderDetail.loading && !orderDetail.data ? (
                  <LoadingState label="Đang tải chi tiết đơn đấu giá…" />
                ) : orderDetail.error ? (
                  <ErrorState cause={orderDetail.error} onRetry={orderDetail.reload} />
                ) : orderDetail.data ? (
                  <div className="page-stack">
                    <div>
                      <div className="info-row"><span>Mã đơn</span><strong className="mono">{orderDetail.data.orderNo}</strong></div>
                      <div className="info-row"><span>Trạng thái đơn</span><strong>{enumStatusLabel(AUCTION_ORDER_STATUS, orderDetail.data.status)}</strong></div>
                      <div className="info-row"><span>Ngày tạo đơn</span><strong>{dateText(orderDetail.data.createdAt)}</strong></div>
                      <div className="info-row"><span>Hạn thanh toán</span><strong>{dateText(orderDetail.data.paymentDeadlineAt)}</strong></div>
                      <div className="info-row"><span>Thời điểm thanh toán</span><strong>{dateText(orderDetail.data.paidAt)}</strong></div>
                      {orderDetail.data.shippedAt && (
                        <div className="info-row"><span>Bàn giao vận chuyển</span><strong>{dateText(orderDetail.data.shippedAt)}</strong></div>
                      )}
                      {orderDetail.data.deliveredAt && (
                        <div className="info-row"><span>Đã giao hàng lúc</span><strong>{dateText(orderDetail.data.deliveredAt)}</strong></div>
                      )}
                    </div>

                    <div>
                      <h3 className="seller-auction-subheading">Chi tiết thanh toán & doanh thu</h3>
                      <AuctionOrderAmounts order={orderDetail.data} />
                    </div>

                    <div className="action-row">
                      <ButtonLink href={ROUTES.seller.auctionOrder(orderDetail.data.id)} variant="secondary" small>
                        Mở trang chi tiết đơn & In hóa đơn
                      </ButtonLink>
                    </div>

                    <AuctionOrderSellerActions orderId={activeOrderId} orderResource={orderDetail} showOrderDetails={false} />
                  </div>
                ) : (
                  <NoData title="Chưa tải được đơn đấu giá" />
                )}
              </Card>
            )}

            {!activeOrderId && result.hasWinner && !orders.loading && (
              <Card className="card-pad">
                <h2>Đơn hàng của người thắng</h2>
                <p className="seller-auction-muted">
                  Chưa có đơn hàng được tạo cho phiên này hoặc đơn đang được đồng bộ từ Commerce. Hãy bấm Tải lại sau ít giây.
                </p>
              </Card>
            )}

            {failedOrders.length > 0 && (
              <Card className="card-pad">
                <h2>Đơn thanh toán thất bại / quá hạn trước đó</h2>
                <div className="page-stack">
                  {failedOrders.map((entry) => (
                    <div key={entry.id} className="seller-auction-failed-order">
                      <div className="info-row">
                        <span>Mã đơn <strong className="mono">{entry.orderNo}</strong></span>
                        <Badge tone="red">{enumStatusLabel(AUCTION_ORDER_STATUS, entry.status)}</Badge>
                      </div>
                      <div className="info-row"><span>Giá trúng</span><strong className="tabular-nums">{formatMoney(entry.winningAmount)}</strong></div>
                      <div className="info-row"><span>Thời điểm hủy</span><strong>{dateText(entry.cancelledAt ?? entry.paymentDeadlineAt)}</strong></div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          <Card className="card-pad seller-auction-product">
            <h2>Thông tin phiên đấu giá</h2>
            {detail ? (
              <>
                <Link className="seller-auction-product-link" href={ROUTES.seller.auctionProduct(detail.productId)}>
                  {detail.primaryImageUrl ? (
                    <div className="auction-ops-detail-image">
                      <BackendImage src={resolveImageUrl(detail.primaryImageUrl)} alt={detail.productName ?? "Sản phẩm đấu giá"} />
                    </div>
                  ) : (
                    <NoData title="Chưa có ảnh sản phẩm" className="compact" />
                  )}
                  <h3>{detail.productName ?? "Xem sản phẩm đấu giá"}</h3>
                </Link>
                <div className="info-row"><span>Mã SKU</span><strong className="mono">{detail.skuId ?? "—"}</strong></div>
                <div className="info-row"><span>Số lượt đặt giá</span><strong>{detail.bidCount}</strong></div>
                <div className="info-row"><span>Giá khởi điểm</span><strong className="tabular-nums">{formatMoney(detail.startPriceAmount)}</strong></div>
                <div className="info-row"><span>Bước giá</span><strong className="tabular-nums">{formatMoney(detail.bidStepAmount)}</strong></div>
                <div className="info-row"><span>Giá sàn</span><strong className="tabular-nums">{formatMoney(workspace.data?.reservePriceAmount ?? null)}</strong></div>
                <div className="info-row"><span>Giá mua ngay</span><strong className="tabular-nums">{formatMoney(detail.buyNowPriceAmount ?? null)}</strong></div>
                <div className="info-row"><span>Bắt đầu</span><strong>{dateText(detail.startedAt ?? detail.scheduledStartAt)}</strong></div>
                <div className="info-row"><span>Kết thúc</span><strong>{dateText(detail.endedAt ?? detail.scheduledEndAt)}</strong></div>
              </>
            ) : (
              <LoadingState label="Đang tải thông tin phiên…" />
            )}
          </Card>
        </div>
      ) : (
        <NoData title="Chưa có kết quả phiên đấu giá" />
      )}
    </div>
  );
}

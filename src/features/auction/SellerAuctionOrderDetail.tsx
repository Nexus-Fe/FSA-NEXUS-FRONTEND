"use client";

import { sellerOrderStatusTone } from "@/features/seller/seller-order-rules";
import { Badge, ButtonLink, Card, PageHeading } from "@/components/ui/Primitives";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { Notice } from "@/components/ui/Notice";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useSession } from "@/components/auth/SessionProvider";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { AUCTION_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import { AuctionOrderSellerActions } from "./AuctionOrderSellerActions";
import { dateText } from "./AuctionPages";
import { auctionOrderService, type AuctionOrderDetail } from "./services/auction-order.service";
import { sellerAuctionService } from "./services/seller-auction.service";
import "./seller-auction.css";

export function AuctionOrderAmounts({ order }: { order: AuctionOrderDetail }) {
  const gross = order.shippingFeeAmount == null ? null : order.winningAmount + order.shippingFeeAmount;
  return <>
    <div className="info-row"><span>Tiền hàng</span><strong>{formatMoney(order.winningAmount)}</strong></div>
    <div className="info-row"><span>Phí vận chuyển</span><strong>{formatMoney(order.shippingFeeAmount)}</strong></div>
    <div className="info-row"><span>Tổng tiền người mua</span><strong>{formatMoney(gross)}</strong></div>
    <div className="info-row"><span>Cọc đã áp dụng</span><strong>{formatMoney(order.depositAmount)}</strong></div>
    <div className="info-row"><span>Khoản thanh toán sau cọc</span><strong>{formatMoney(order.totalAmount)}</strong></div>
    <div className="info-row"><span>Phí sàn</span><strong>−{formatMoney(order.platformFeeAmount)}</strong></div>
    <div className="info-row"><span>Tiền người bán nhận</span><strong>{formatMoney(order.sellerReceiveAmount)}</strong></div>
  </>;
}

export function SellerAuctionOrderDetail({ orderId, openShipping }: { orderId: string; openShipping: boolean }) {
  const { user } = useSession();
  const resource = useApiResource(user?.id ? `seller-auction-order:${orderId}` : null,
    (signal) => auctionOrderService.detail(orderId, signal));
  const order = resource.data?.sellerId?.toLowerCase() === user?.id.toLowerCase() ? resource.data : null;
  const auction = useApiResource(order ? `seller-auction-workspace:${order.auctionId}` : null,
    (signal) => sellerAuctionService.detail(order?.auctionId ?? "", signal));

  return <div className="auction-surface seller-auction-order-page">
    <div className="seller-auction-no-print">
      <PageHeading title={order ? `Đơn đấu giá ${order.orderNo}` : "Chi tiết đơn đấu giá"} action={<div className="action-row">
        <ButtonLink href={ROUTES.seller.auctionOrders} variant="secondary">Danh sách đơn</ButtonLink>
        {order && <ButtonLink href={ROUTES.seller.auction(order.auctionId)} variant="secondary">Về phiên đấu giá</ButtonLink>}
        {order && <button type="button" className="button button-primary" onClick={() => window.print()}>
          {order.invoice ? "In hóa đơn" : "In phiếu thông tin đơn"}
        </button>}
      </div>} />
    </div>
    {resource.loading && !order && <LoadingState label="Đang tải đơn đấu giá…" />}
    {resource.error && <ErrorState cause={resource.error} onRetry={resource.reload} />}
    {resource.data && !order && <Notice tone="danger" role="alert">Bạn không có quyền quản lý đơn đấu giá này.</Notice>}
    {order && <>
      <div className="seller-auction-print-heading"><h1>{order.invoice ? `Hóa đơn ${order.invoice.invoiceNo}` : "Phiếu thông tin đơn đấu giá"}</h1></div>
      <div className="seller-auction-detail-grid">
        <div className="page-stack">
          <Card className="card-pad">
            <h2>Thông tin đơn</h2>
            <div className="info-row"><span>Mã đơn</span><strong>{order.orderNo}</strong></div>
            <div className="info-row"><span>Trạng thái</span><Badge tone={sellerOrderStatusTone(order.status)}>{statusLabel(AUCTION_ORDER_STATUS, order.status)}</Badge></div>
            <div className="info-row"><span>Ngày tạo</span><strong>{dateText(order.createdAt)}</strong></div>
            <div className="info-row"><span>Thanh toán</span><strong>{dateText(order.paidAt)}</strong></div>
            {order.invoice && <div className="info-row"><span>Hóa đơn</span><strong>{order.invoice.invoiceNo} · {dateText(order.invoice.issuedAt)}</strong></div>}
          </Card>
          <Card className="card-pad">
            <h2>Tiền hàng</h2>
            <AuctionOrderAmounts order={order} />
          </Card>
          <section id="auction-shipping"><Card className="card-pad">
            <AuctionOrderSellerActions orderId={order.id} orderResource={resource} showOrderDetails={false} openShipping={openShipping} />
          </Card></section>
        </div>
        <Card className="card-pad seller-auction-product">
          <h2>Phiên đấu giá</h2>
          <ThumbnailBox src={resolveImageUrl(order.imageUrl ?? null)} alt={order.productName} />
          <p><strong>{order.productName}</strong></p>
          <div className="info-row"><span>Mã phiên</span><strong className="mono">{order.auctionId}</strong></div>
          {auction.data && <>
            <div className="info-row"><span>Bắt đầu</span><strong>{dateText(auction.data.detail.startedAt ?? auction.data.detail.scheduledStartAt)}</strong></div>
            <div className="info-row"><span>Kết thúc</span><strong>{dateText(auction.data.detail.endedAt ?? auction.data.detail.scheduledEndAt)}</strong></div>
            <div className="info-row"><span>Giá khởi điểm</span><strong>{formatMoney(auction.data.detail.startPriceAmount)}</strong></div>
          </>}
          {auction.error && <ErrorState cause={auction.error} onRetry={auction.reload} />}
        </Card>
      </div>
    </>}
  </div>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { AdminPagination, Badge, Card, clickableRowProps, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { AUCTION_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import { dateText } from "./AuctionPages";
import { auctionOrderService } from "./services/auction-order.service";
import "./seller-auction.css";

const statuses = [
  { value: "", label: "Tất cả" },
  { value: "PendingPayment", label: "Chờ thanh toán" },
  { value: "Paid", label: "Đã thanh toán, chờ xác nhận" },
  { value: "Confirmed", label: "Chờ lấy hàng" },
  { value: "Shipping", label: "Đang giao hàng" },
  { value: "Delivered", label: "Đã giao hàng" },
  { value: "Completed", label: "Hoàn tất" },
  { value: "Cancelled", label: "Đã hủy" },
  { value: "Returning", label: "Đang hoàn hàng" },
  { value: "Refunded", label: "Đã hoàn tiền" },
];

export function SellerAuctionOrders() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState("");
  const orders = useApiResource(`seller-auction-orders:${page}:${pageSize}:${statusFilter}`,
    (signal) => auctionOrderService.sellerList(page, signal, { status: statusFilter }, pageSize), { keepPreviousData: true });
  const data = orders.data;

  return <div className="auction-surface">
    <PageHeading title="Đơn hàng đấu giá" description="Theo dõi thanh toán và phản hồi đơn của người thắng." />
    <div className="auction-settlement-filters">
      <label className="field-wrap auction-settlement-filter">Trạng thái đơn
        <select className="select-field" value={statusFilter}
          onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}>
          {statuses.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
    {orders.error && <ErrorState cause={orders.error} onRetry={orders.reload} />}
    {orders.loading && !data ? <LoadingState label="Đang tải đơn đấu giá…" /> : data?.items.length ? <Card>
      <div className="table-scroll"><table className="data-table auction-operations-table">
        <thead><tr><th>Mã đơn</th><th>Sản phẩm</th><th>Mã vận đơn GHN</th><th>Giá trúng</th>
          <th>Ngày tạo</th><th>Trạng thái</th><th>Vận chuyển</th></tr></thead>
        <tbody>{data.items.map((order) => {
          const detailHref = ROUTES.seller.auctionOrder(order.id);
          const status = order.status.toLowerCase();
          const tone = order.paymentFailed || status === "cancelled" ? "red" : status === "paid" ? "sky" :
            status === "completed" ? "green" : "slate";
          return <tr key={order.id} {...clickableRowProps(() => router.push(detailHref), "Xem đơn đấu giá")}>
            <td><Link href={detailHref}><strong>{order.orderNo}</strong></Link></td>
            <td><TruncatedText text={order.productName} label="Tên sản phẩm" maxWidth={240} /></td>
            <td>{order.trackingCode ? <strong className="mono">{order.trackingCode}</strong> : "—"}</td>
            <td className="tabular-nums">{formatMoney(order.winningAmount)}</td>
            <td>{dateText(order.createdAt)}</td>
            <td><Badge tone={tone}>{order.paymentFailed ? "Thanh toán thất bại" : statusLabel(AUCTION_ORDER_STATUS, order.status)}</Badge></td>
            <td>{order.trackingCode ? <Link href={`${detailHref}?shipping=1#auction-shipping`}>Xem vận chuyển</Link> : "—"}</td>
          </tr>;
        })}</tbody>
      </table></div>
      <AdminPagination page={page} pageSize={data.pageSize} totalItems={data.totalCount}
        totalPages={data.totalPages} loading={orders.loading} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} itemLabel="đơn đấu giá" />
    </Card> : !orders.error && <NoData title="Chưa có đơn đấu giá" />}
  </div>;
}

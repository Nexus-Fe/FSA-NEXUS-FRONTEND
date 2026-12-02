"use client";

import Link from "next/link";
import { useState } from "react";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { CopyableId } from "@/components/ui/CopyableId";
import { Icon } from "@/components/ui/Icon";
import { AdminPagination, Badge, Card, NoData } from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { auctionOrderService } from "@/features/auction/services/auction-order.service";
import { OrderProgressStepper } from "@/features/fulfillment/components/OrderProgressStepper";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { operationsOrderStatusTone } from "@/lib/order-status-tone";
import { AUCTION_ORDER_STATUS, SUB_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import type { Page } from "../ledger/ledger.service";

type AdminAuctionOrder = {
  id: string; auctionId: string; orderNo: string; productName: string; orderSource: string; status: string;
  winningAmount: number; depositAmount: number; shippingFeeAmount: number | null; totalAmount: number | null; createdAt: string;
};

const sources: Record<string, string> = { WINNER: "Hạng nhất", RUNNERUP: "Người về nhì", SECONDCHANCE: "Người về nhì", REPLACEMENTWINNER: "Người về nhì", BUYNOW: "Mua ngay" };
const sourceLabel = (source?: string) => sources[source?.replace(/[^a-z]/gi, "").toUpperCase() ?? ""] ?? source ?? "Đấu giá";

function readShippingAddress(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    const address = JSON.parse(raw) as {
      fullName?: string;
      phoneNumber?: string;
      addressLine?: string;
      wardName?: string;
      districtName?: string;
      provinceName?: string;
    } | null;
    return {
      name: address?.fullName,
      phone: address?.phoneNumber,
      text: [address?.addressLine, address?.wardName, address?.districtName, address?.provinceName].filter(Boolean).join(", "),
    };
  } catch {
    return { text: raw };
  }
}

export function AdminAuctionOrderList({ initialId }: { initialId: string | null }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState(initialId);
  const list = useApiResource(`admin-auction-orders:${page}:${keyword}`, async (signal) => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20", search: keyword });
    return unwrap(await api.get<ApiResponse<Page<AdminAuctionOrder>> | Page<AdminAuctionOrder>>(
      `/api/v1/admin/sub-orders/auction-orders?${params}`, { signal },
    ));
  }, { keepPreviousData: true });
  const detail = useApiResource(selectedId ? `admin-auction-order:${selectedId}` : null,
    (signal) => auctionOrderService.detail(selectedId!, signal));
  const order = detail.data;
  const shipping = readShippingAddress(order?.shippingAddress);
  const grossTotal = order && order.shippingFeeAmount != null ? order.winningAmount + order.shippingFeeAmount : null;
  const pagination = list.data?.pagination;
  const closeDetail = () => setSelectedId(null);

  return <>
    <Card className="card-pad">
      <form className="ops-filters" onSubmit={(event) => { event.preventDefault(); setPage(1); setKeyword(search.trim()); }}>
        <label className="field-wrap">Mã đơn hoặc tên sản phẩm
          <input className="field" type="search" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button className="button button-primary" type="submit">Tìm kiếm</button>
      </form>
      {list.error && <ErrorState cause={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <p role="status">Đang tải đơn đấu giá…</p>}
      {list.data && (list.data.items.length ? <div className="table-scroll"><table className="data-table">
        <thead><tr><th>Đơn đấu giá</th><th>Sản phẩm</th><th>Nguồn đơn</th><th>Trạng thái</th><th>Giá đặt</th><th>Tiền cọc</th><th>Còn lại gồm phí giao hàng</th><th>Chi tiết</th></tr></thead>
        <tbody>{list.data.items.map((item) => <tr key={item.id}>
          <td>{item.orderNo}<div className="admin-suborders-subtext">{formatDateTimeVN(item.createdAt)}</div></td>
          <td>{item.productName}</td><td>{sourceLabel(item.orderSource)}</td>
          <td><Badge tone={operationsOrderStatusTone(item.status)}>{statusLabel(SUB_ORDER_STATUS, item.status)}</Badge></td>
          <td>{formatMoney(item.winningAmount)}</td><td>{formatMoney(item.depositAmount)}</td><td>{formatMoney(item.totalAmount)}</td>
          <td><button type="button" className="button button-secondary button-small" onClick={() => setSelectedId(item.id)}>Xem chi tiết</button></td>
        </tr>)}</tbody>
      </table></div> : <NoData title="Chưa có đơn đấu giá phù hợp" />)}
      {pagination && <AdminPagination page={page} pageSize={pagination.pageSize} totalItems={pagination.totalCount}
        totalPages={pagination.totalPages} loading={list.loading} onPageChange={setPage} itemLabel="đơn đấu giá" />}
    </Card>
    <Modal open={selectedId !== null} title={order?.orderNo ? `Chi tiết đơn đấu giá ${order.orderNo}` : "Chi tiết đơn đấu giá"}
      size="lg" onClose={closeDetail}
      footer={<div className="admin-suborders-modal-footer">
        {order && <Link className="button button-secondary button-small" href={ROUTES.admin.auction(order.auctionId)}>
          Mở phiên đấu giá
        </Link>}
        {order?.trackingCode && <Link className="button button-secondary button-small"
          href={`${ROUTES.admin.shipments}?code=${encodeURIComponent(order.trackingCode)}`}>
          <Icon name="truck" size={14} />
          Mở trong Giả lập GHN
        </Link>}
        <button className="button button-secondary button-small" type="button" onClick={closeDetail}>Đóng</button>
      </div>}>
      {detail.error && <ErrorState cause={detail.error} onRetry={detail.reload} />}
      {!order && !detail.error && <LoadingState label="Đang tải chi tiết đơn đấu giá…" />}
      {order && <div className="admin-suborders-modal-stack">
        <div className="admin-suborders-head-strip">
          <div className="admin-suborders-badges">
            <Badge tone={operationsOrderStatusTone(order.status)}>{statusLabel(AUCTION_ORDER_STATUS, order.status)}</Badge>
            <Badge tone="slate">{sourceLabel(order.orderSource)}</Badge>
            {order.paymentMethod && <Badge tone="indigo">
              {order.paymentMethod.toUpperCase() === "WALLET" ? "Ví Nexus" : order.paymentMethod}
            </Badge>}
          </div>
          <span className="admin-suborders-subtext">Tạo lúc {formatDateTimeVN(order.createdAt)}</span>
        </div>
        <OrderProgressStepper viewer="operations" status={order.status} orderNo={order.orderNo}
          createdAt={order.createdAt} shippedAt={order.shippedAt} deliveredAt={order.deliveredAt} completedAt={order.completedAt} />

        <section className="admin-suborders-breakdown-card">
          <div className="action-row">
            <ThumbnailBox src={resolveImageUrl(order.imageUrl ?? null)} alt="" />
            <strong>{order.productName}</strong>
          </div>
          <div className="admin-suborders-kv-grid">
            <div className="info-row"><span>ID đơn đấu giá</span><strong><CopyableId id={order.id} /></strong></div>
            <div className="info-row"><span>ID phiên đấu giá</span><strong><CopyableId id={order.auctionId} /></strong></div>
            <div className="info-row"><span>Mã người bán</span><strong><CopyableId id={order.sellerId} /></strong></div>
            {order.buyerId && <div className="info-row"><span>Mã người mua</span><strong><CopyableId id={order.buyerId} /></strong></div>}
          </div>
        </section>

        <div className="admin-suborders-modal-grid">
          <section className="admin-suborders-breakdown-card">
            <h3>Thanh toán của người mua</h3>
            <div className="info-row"><span>Tiền hàng</span><strong className="tabular-nums">{formatMoney(order.winningAmount)}</strong></div>
            <div className="info-row"><span>Phí giao hàng</span><strong className="tabular-nums">{formatMoney(order.shippingFeeAmount)}</strong></div>
            <div className="info-row"><span>Tổng tiền gồm cọc</span><strong className="tabular-nums">{formatMoney(grossTotal)}</strong></div>
            <div className="info-row"><span>Cọc đã áp dụng</span><strong className="tabular-nums">{formatMoney(order.depositAmount)}</strong></div>
            <div className="info-row admin-suborders-highlight-row">
              <span>{order.paidAt ? "Đã thanh toán thêm sau cọc" : "Cần thanh toán thêm sau cọc"}</span>
              <strong className="tabular-nums">{formatMoney(order.totalAmount)}</strong>
            </div>
            <div className="info-row"><span>Thời điểm thanh toán</span><strong>{formatDateTimeVN(order.paidAt, "Chưa thanh toán")}</strong></div>
          </section>
          <section className="admin-suborders-breakdown-card">
            <h3>Phân bổ theo đơn</h3>
            <div className="info-row admin-suborders-green-row">
              <span>Tiền phân bổ cho người bán</span><strong className="tabular-nums">{formatMoney(order.sellerReceiveAmount)}</strong>
            </div>
            <div className="info-row"><span>Phí sàn</span><strong className="tabular-nums">{formatMoney(order.platformFeeAmount)}</strong></div>
          </section>
        </div>

        <section className="admin-suborders-breakdown-card">
          <h3>Giao hàng</h3>
          <div className="admin-suborders-kv-grid">
            <div className="info-row"><span>Mã vận đơn</span><strong className="mono">{order.trackingCode || "Chưa tạo"}</strong></div>
            <div className="info-row"><span>Dự kiến giao hàng</span><strong>{formatDateTimeVN(order.estimatedDeliveryAt)}</strong></div>
            <div className="info-row admin-suborders-kv-full">
              <span>Người nhận</span>
              <strong>{[shipping?.name, order.contactPhone || shipping?.phone].filter(Boolean).join(" · ") || "—"}</strong>
            </div>
            <div className="info-row admin-suborders-kv-full"><span>Địa chỉ nhận hàng</span><strong>{shipping?.text || "—"}</strong></div>
          </div>
        </section>
      </div>}
    </Modal>
  </>;
}

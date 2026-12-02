"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminPagination, Badge, Card, NoData } from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { auctionOrderService } from "@/features/auction/services/auction-order.service";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { operationsOrderStatusTone } from "@/lib/order-status-tone";
import { SUB_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import { formatMoney } from "@/lib/presentation";
import type { Page } from "../ledger/ledger.service";

type AdminAuctionOrder = {
  id: string; auctionId: string; orderNo: string; productName: string; orderSource: string; status: string;
  winningAmount: number; depositAmount: number; shippingFeeAmount: number | null; totalAmount: number | null; createdAt: string;
};

const sources: Record<string, string> = { WINNER: "Hạng nhất", RUNNERUP: "Người về nhì", SECONDCHANCE: "Người về nhì", REPLACEMENTWINNER: "Người về nhì", BUYNOW: "Mua ngay" };
const sourceLabel = (source?: string) => sources[source?.replace(/[^a-z]/gi, "").toUpperCase() ?? ""] ?? source ?? "Đấu giá";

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
  const pagination = list.data?.pagination;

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
    <Modal open={selectedId !== null} title={order?.orderNo ? `Đơn đấu giá ${order.orderNo}` : "Chi tiết đơn đấu giá"}
      size="lg" onClose={() => setSelectedId(null)}
      footer={<button className="button button-secondary" type="button" onClick={() => setSelectedId(null)}>Đóng</button>}>
      {detail.error && <ErrorState cause={detail.error} onRetry={detail.reload} />}
      {!order && !detail.error && <p role="status">Đang tải chi tiết đơn…</p>}
      {order && <div className="page-stack">
        <h3>{order.productName}</h3>
        <div className="action-row">
          <Badge tone={operationsOrderStatusTone(order.status)}>{statusLabel(SUB_ORDER_STATUS, order.status)}</Badge>
          <Badge tone="slate">{sourceLabel(order.orderSource)}</Badge>
        </div>
        <dl className="admin-suborders-kv-grid">
          <div><dt>Giá đặt</dt><dd>{formatMoney(order.winningAmount)}</dd></div>
          <div><dt>Cọc áp dụng</dt><dd>{formatMoney(order.depositAmount)}</dd></div>
          <div><dt>Phí giao hàng</dt><dd>{formatMoney(order.shippingFeeAmount)}</dd></div>
          <div><dt>Còn lại gồm phí giao hàng</dt><dd>{formatMoney(order.totalAmount)}</dd></div>
          <div><dt>Phân bổ seller</dt><dd>{formatMoney(order.sellerReceiveAmount)}</dd></div>
          <div><dt>Phí sàn</dt><dd>{formatMoney(order.platformFeeAmount)}</dd></div>
          <div><dt>Vận đơn</dt><dd>{order.trackingCode || "Chưa tạo"}</dd></div>
          <div><dt>Thanh toán lúc</dt><dd>{order.paidAt ? formatDateTimeVN(order.paidAt) : "Chưa thanh toán"}</dd></div>
        </dl>
        <div className="action-row">
          <Link className="button button-secondary" href={ROUTES.admin.auction(order.auctionId)}>Mở phiên đấu giá</Link>
          {order.trackingCode && <Link className="button button-secondary" href={`${ROUTES.admin.shipments}?code=${encodeURIComponent(order.trackingCode)}`}>Mở vận đơn</Link>}
        </div>
      </div>}
    </Modal>
  </>;
}

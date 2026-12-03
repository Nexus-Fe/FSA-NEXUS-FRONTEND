"use client";

import { operationsOrderStatusTone } from "@/lib/order-status-tone";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { AdminPagination, Badge, Card, clickableRowProps, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { CopyableId } from "@/components/ui/CopyableId";
import { DatePicker } from "@/components/ui/DatePicker";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { AdminAuctionOrderList } from "./AdminAuctionOrderList";
import { getOrderSubOrders } from "../ledger/order-cash-flow.service";
import { SelectBox, type SelectBoxOption } from "@/components/ui/SelectBox";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { DataState, ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { OrderProgressStepper, ShipmentTimelineList } from "@/features/fulfillment";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { ORDER_STATUS, SUB_ORDER_STATUS, statusLabel } from "@/lib/status-labels";
import {
  subOrderRevenueService,
  type AdminSubOrderSummary,
  type SubOrderRevenueFilter,
} from "./suborder-revenue.service";
import "./AdminSubOrderRevenueScreen.css";

const STATUS_OPTIONS: readonly SelectBoxOption[] = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "PendingPayment", label: "Chờ thanh toán" },
  { value: "Paid", label: "Đã thanh toán" },
  { value: "Confirmed", label: "Chờ lấy hàng" },
  { value: "Shipping", label: "Đang giao hàng" },
  { value: "Delivered", label: "Đã giao hàng" },
  { value: "Completed", label: "Hoàn tất" },
  { value: "Cancelled", label: "Đã hủy" },
  { value: "Refunded", label: "Đã hoàn tiền" },
];

const PAYMENT_OPTIONS: readonly SelectBoxOption[] = [
  { value: "", label: "Tất cả phương thức" },
  { value: "Wallet", label: "Ví Nexus" },
  { value: "Cod", label: "Thanh toán khi nhận hàng (COD)" },
  { value: "Stripe", label: "Thẻ quốc tế (Stripe)" },
];

const SETTLED_OPTIONS: readonly SelectBoxOption[] = [
  { value: "", label: "Tất cả quyết toán" },
  { value: "true", label: "Đã quyết toán đơn" },
  { value: "false", label: "Chưa quyết toán đơn" },
];

function formatDateTime(iso?: string | null): string {
  return formatDateTimeVN(iso);
}

function paymentLabel(method?: string | null): string {
  const key = (method ?? "").toUpperCase();
  if (key === "WALLET") return "Ví Nexus";
  if (key === "STRIPE") return "Stripe";
  if (key === "COD") return "COD";
  return method || "—";
}

function settlementBadge(subOrder: AdminSubOrderSummary): { label: string; tone: "green" | "amber" | "slate" } {
  if (subOrder.isEscrowSettled) {
    return { label: "Đã quyết toán đơn", tone: "green" };
  }
  const st = subOrder.status.toUpperCase();
  if (st === "CANCELLED" || st === "REFUNDED") {
    return { label: "Không thu (đã hủy/hoàn)", tone: "slate" };
  }
  if (subOrder.paymentMethod.toUpperCase() === "COD" && subOrder.platformFeeAmount === 0) {
    return { label: "COD · phí 0%", tone: "slate" };
  }
  return { label: "Chờ hoàn tất", tone: "amber" };
}

export function AdminSubOrderRevenueScreen() {
  const [auctionOrderId, setAuctionOrderId] = useState(() => {
    if (typeof window === "undefined") return null;
    const id = new URLSearchParams(window.location.search).get("auctionOrderId");
    return id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : null;
  });
  const [activeTab, setActiveTab] = useState<"suborders" | "auction-orders" | "wallet-credits">(auctionOrderId ? "auction-orders" : "suborders");
  const [subOrderPage, setSubOrderPage] = useState(1);
  const [subOrderPageSize, setSubOrderPageSize] = useState(10);
  const [walletPage, setWalletPage] = useState(1);
  const [walletPageSize, setWalletPageSize] = useState(10);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [isEscrowSettled, setIsEscrowSettled] = useState<"" | "true" | "false">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const value = new URLSearchParams(window.location.search).get("subOrderId");
    return value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value : null;
  });
  const [selectedSummary, setSelectedSummary] = useState<AdminSubOrderSummary | null>(null);

  const filter: SubOrderRevenueFilter = useMemo(
    () => ({
      page: subOrderPage,
      pageSize: subOrderPageSize,
      search: appliedSearch,
      status,
      paymentMethod,
      isEscrowSettled,
      fromDate,
      toDate,
    }),
    [subOrderPage, subOrderPageSize, appliedSearch, status, paymentMethod, isEscrowSettled, fromDate, toDate],
  );

  const filterKey = `${appliedSearch}|${status}|${paymentMethod}|${isEscrowSettled}|${fromDate}|${toDate}`;

  const subOrdersRes = useApiResource(
    `admin-suborders:${subOrderPage}:${subOrderPageSize}:${filterKey}`,
    (signal) => subOrderRevenueService.listSubOrders(filter, signal),
    { keepPreviousData: true },
  );

  const revenueSummaryRes = useApiResource(
    `admin-suborders-summary:${filterKey}`,
    (signal) => subOrderRevenueService.getRevenueSummary(filter, signal),
  );

  const platformRevenueRes = useApiResource(
    `admin-platform-revenue:${walletPage}:${walletPageSize}:${fromDate}|${toDate}`,
    (signal) =>
      subOrderRevenueService.getPlatformRevenue(
        { page: walletPage, pageSize: walletPageSize, fromDate, toDate },
        signal,
      ),
    { keepPreviousData: true },
  );

  function reloadAll() {
    subOrdersRes.reload();
    revenueSummaryRes.reload();
    platformRevenueRes.reload();
  }

  function applySearch(event: FormEvent) {
    event.preventDefault();
    if (activeTab !== "suborders") return;
    setAppliedSearch(searchInput.trim());
    setSubOrderPage(1);
  }

  function resetFilters() {
    setSearchInput("");
    setAppliedSearch("");
    setStatus("");
    setPaymentMethod("");
    setIsEscrowSettled("");
    setFromDate("");
    setToDate("");
    setSubOrderPage(1);
    setWalletPage(1);
  }

  function openSubOrderModal(subOrderId: string, summary?: AdminSubOrderSummary) {
    setSelectedSubOrderId(subOrderId);
    setSelectedSummary(summary ?? null);
  }

  const summary = revenueSummaryRes.data;
  const wallet = platformRevenueRes.data;
  const subOrderItems = subOrdersRes.data?.items ?? [];
  const subOrderPaging = subOrdersRes.data?.pagination;
  const walletItems = wallet?.transactions.items ?? [];
  const walletPaging = wallet?.transactions.pagination;

  return (
    <div className="page-stack admin-suborders-page">
      <PageHeading
        overline="Quản trị tài chính & đơn con"
        title="Đơn hàng con & Doanh thu hệ thống"
        description="Đối chiếu tiền trên đơn con với phí đã ghi có vào ví sàn."
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={ROUTES.admin.platformFee} className="button button-secondary button-small">
              <Icon name="percent" size={14} />
              Cài đặt phí sàn
            </Link>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={reloadAll}
              disabled={subOrdersRes.loading || revenueSummaryRes.loading || platformRevenueRes.loading}
            >
              <Icon name="refreshCw" size={14} />
              Làm mới
            </button>
          </div>
        }
      />

      <Card className="admin-revenue-wallet">
        <div className="admin-revenue-wallet-heading">
          <span className="admin-revenue-wallet-icon"><Icon name="wallet" size={22} /></span>
          <div>
            <h2>Ví doanh thu sàn</h2>
            {wallet?.systemWalletId && <span className="admin-revenue-wallet-id">Mã ví <CopyableId id={wallet.systemWalletId} /></span>}
          </div>
          <Link href={ROUTES.admin.ledgerJournal} className="button button-secondary button-small">
            <Icon name="bookOpen" size={15} /> Mở sổ cái
          </Link>
        </div>
        {platformRevenueRes.loading && !wallet ? <p role="status">Đang tải thông tin ví…</p>
          : platformRevenueRes.error ? <div className="admin-revenue-wallet-message">
            <p role="alert">Không tải được thông tin ví.</p>
            <button type="button" className="button button-secondary button-small" onClick={platformRevenueRes.reload}>Thử lại</button>
          </div>
          : wallet?.systemWalletId ? <dl className="admin-revenue-wallet-metrics tabular-nums">
            <div><dt>Số dư hiện tại</dt><dd>{formatMoney(wallet.currentBalance)}</dd></div>
            <div><dt>Phí đã ghi có từ trước đến nay</dt><dd>{formatMoney(wallet.allTimeCreditedAmount)}</dd></div>
          </dl>
          : <p>Ví doanh thu chưa được khởi tạo.</p>}
      </Card>

      {activeTab === "suborders" && (
        <div className="admin-suborders-order-metrics">
          <Card className="stat-card">
            <div className="stat-top">
              <span>Phí sàn theo đơn</span>
              <span className="stat-icon">
                <Icon name="percent" size={16} />
              </span>
            </div>
            <strong className="tabular-nums admin-suborders-stat-value">
              {summary ? formatMoney(summary.totalPlatformFeeAmount) : revenueSummaryRes.loading ? "Đang tải…" : "—"}
            </strong>
            <small className="tabular-nums">
              {summary
                ? `${summary.settledSubOrders} đơn đã quyết toán · ${summary.pendingSettlementSubOrders} đơn chờ hoàn tất`
                : "Theo bộ lọc SubOrder hiện tại"}
            </small>
          </Card>

          <Card className="stat-card">
            <div className="stat-top">
              <span>Phí theo đơn sau voucher</span>
              <span className="stat-icon">
                <Icon name="coins" size={16} />
              </span>
            </div>
            <strong className="tabular-nums admin-suborders-stat-value is-green">
              {summary ? formatMoney(summary.netPlatformRevenueAmount) : revenueSummaryRes.loading ? "Đang tải…" : "—"}
            </strong>
            <small className="tabular-nums">
              {summary
                ? `Sau trợ giá voucher sàn (-${formatMoney(summary.totalSystemDiscountAmount)})`
                : "Phí tính trên đơn trừ trợ giá voucher sàn"}
            </small>
          </Card>

          <Card className="stat-card">
            <div className="stat-top">
              <span>Tiền seller theo đơn</span>
              <span className="stat-icon">
                <Icon name="store" size={16} />
              </span>
            </div>
            <strong className="tabular-nums admin-suborders-stat-value">
              {summary ? formatMoney(summary.totalSellerReceiveAmount) : revenueSummaryRes.loading ? "Đang tải…" : "—"}
            </strong>
            <small className="tabular-nums">
              {summary
                ? `Tiền hàng ${formatMoney(summary.totalItemsAmount)} · Ship ${formatMoney(summary.totalShippingFeeAmount)}`
                : "Tiền seller và phí ship theo đơn"}
            </small>
          </Card>
        </div>
      )}

      <FluidChoiceBar
        ariaLabel="Đơn con và giao dịch ví"
        mode="tabs"
        value={activeTab}
        onChange={(tab) => { setActiveTab(tab); setAuctionOrderId(null); }}
        options={[
          { value: "suborders", label: `Đơn con thường (${summary?.totalSubOrders ?? subOrderPaging?.totalCount ?? 0})` },
          { value: "auction-orders", label: "Đơn đấu giá" },
          { value: "wallet-credits", label: `Giao dịch ví (${wallet?.totalTransactions ?? 0})` },
        ]}
      />

      {activeTab !== "auction-orders" && <Card className="card-pad">
        <form className="ops-filters" style={{ margin: 0 }} onSubmit={applySearch}>
          {activeTab === "suborders" && (
            <>
              <label>
                Tìm mã đơn con hoặc vận đơn
                <input
                  className="field"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Ví dụ: SUB-2026... hoặc mã GHN"
                />
              </label>
              <label>
                Trạng thái đơn con
                <SelectBox
                  ariaLabel="Trạng thái đơn con"
                  value={status}
                  options={STATUS_OPTIONS}
                  onChange={(v) => {
                    setStatus(v);
                    setSubOrderPage(1);
                  }}
                />
              </label>
              <label>
                Thanh toán
                <SelectBox
                  ariaLabel="Phương thức thanh toán"
                  value={paymentMethod}
                  options={PAYMENT_OPTIONS}
                  onChange={(v) => {
                    setPaymentMethod(v);
                    setSubOrderPage(1);
                  }}
                />
              </label>
              <label>
                Quyết toán hệ thống
                <SelectBox
                  ariaLabel="Trạng thái quyết toán"
                  value={isEscrowSettled}
                  options={SETTLED_OPTIONS}
                  onChange={(v) => {
                    setIsEscrowSettled(v as "" | "true" | "false");
                    setSubOrderPage(1);
                  }}
                />
              </label>
            </>
          )}
          <label>
            Từ ngày
            <DatePicker
              value={fromDate}
              allowPast
              placeholder="Từ ngày"
              onChange={(v) => {
                setFromDate(v);
                setSubOrderPage(1);
                setWalletPage(1);
              }}
            />
          </label>
          <label>
            Đến ngày
            <DatePicker
              value={toDate}
              allowPast
              placeholder="Đến ngày"
              onChange={(v) => {
                setToDate(v);
                setSubOrderPage(1);
                setWalletPage(1);
              }}
            />
          </label>
          <div className="admin-suborders-filter-actions">
            {activeTab === "suborders" && <button type="submit" className="button button-primary">
              <Icon name="search" size={15} />
              Tìm kiếm
            </button>}
            <button type="button" className="button button-secondary" onClick={activeTab === "suborders" ? resetFilters : () => {
              setFromDate("");
              setToDate("");
              setWalletPage(1);
              setSubOrderPage(1);
            }}>
              {activeTab === "suborders" ? "Đặt lại" : "Xóa lọc ngày"}
            </button>
          </div>
        </form>
      </Card>}

      {activeTab === "auction-orders" ? <AdminAuctionOrderList initialId={auctionOrderId} /> : activeTab === "suborders" ? (
        <Card>
          {summary && (
            <div className="admin-suborders-summary-strip">
              <div className="admin-suborders-summary-strip-metrics tabular-nums">
                <span>
                  Tổng SubOrder: <strong>{summary.totalSubOrders}</strong>
                </span>
                <span>
                  Hoàn tất: <strong>{summary.completedSubOrders}</strong>
                </span>
                <span>
                  Đã quyết toán: <strong>{summary.settledSubOrders}</strong>
                </span>
                <span>
                  Tổng chiết khấu: <strong className="admin-suborders-fee-amount">{formatMoney(summary.totalPlatformFeeAmount)}</strong>
                </span>
              </div>
            </div>
          )}

          {subOrdersRes.loading && !subOrdersRes.data ? (
            <div className="admin-suborders-state">
              <TableSkeleton rows={6} cols={9} label="Đang tải danh sách SubOrder…" />
            </div>
          ) : subOrdersRes.error ? (
            <div className="admin-suborders-state">
              <ErrorState cause={subOrdersRes.error} operation="read" />
            </div>
          ) : subOrderItems.length === 0 ? (
            <div className="admin-suborders-state">
              <NoData title="Không có SubOrder nào phù hợp bộ lọc" />
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã SubOrder</th>
                    <th>Gian hàng / Seller</th>
                    <th>Trạng thái</th>
                    <th>Thanh toán</th>
                    <th className="text-right">Tiền hàng & Ship</th>
                    <th className="text-right">Chiết khấu sàn</th>
                    <th className="text-right">Seller nhận</th>
                    <th>Cộng hệ thống</th>
                    <th>Thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  {subOrderItems.map((item) => {
                    const settle = settlementBadge(item);
                    return (
                      <tr
                        key={item.subOrderId}
                        {...clickableRowProps(
                          () => openSubOrderModal(item.subOrderId, item),
                          "Nhấn để theo dõi chi tiết SubOrder và phân rã tài chính",
                        )}
                      >
                        <td>
                          <button
                            type="button"
                            className="admin-suborders-code-btn mono"
                            onClick={() => openSubOrderModal(item.subOrderId, item)}
                          >
                            {item.subOrderNo}
                          </button>
                          <span className="admin-suborders-subtext tabular-nums">
                            {item.itemCount} sản phẩm{item.trackingCode ? ` · ${item.trackingCode}` : ""}
                          </span>
                        </td>
                        <td>
                          <strong>
                            <TruncatedText
                              text={item.shopName || `Shop ${item.sellerId.slice(0, 8)}`}
                              label="Tên gian hàng"
                              maxWidth={180}
                            />
                          </strong>
                          <span className="admin-suborders-subtext">
                            <CopyableId id={item.sellerId} />
                          </span>
                        </td>
                        <td>
                          <Badge tone={operationsOrderStatusTone(item.status)}>
                            {statusLabel(SUB_ORDER_STATUS, item.status)}
                          </Badge>
                        </td>
                        <td>
                          <Badge tone={item.paymentMethod.toUpperCase() === "COD" ? "amber" : "indigo"}>
                            {paymentLabel(item.paymentMethod)}
                          </Badge>
                        </td>
                        <td className="text-right tabular-nums">
                          <strong>{formatMoney(item.itemsAmount)}</strong>
                          <span className="admin-suborders-subtext">
                            Ship: {formatMoney(item.shippingFeeAmount)}
                          </span>
                        </td>
                        <td className="text-right tabular-nums">
                          <span className="admin-suborders-fee-amount">
                            {formatMoney(item.platformFeeAmount)}
                          </span>
                          <span className="admin-suborders-subtext">
                            {item.platformFeePercent != null ? `${item.platformFeePercent}%` : "—"}
                          </span>
                        </td>
                        <td className="text-right tabular-nums">
                          <strong>{formatMoney(item.sellerReceiveAmount)}</strong>
                          {item.systemDiscountAmount > 0 && (
                            <span className="admin-suborders-subtext">
                              Trợ giá: {formatMoney(item.systemDiscountAmount)}
                            </span>
                          )}
                        </td>
                        <td>
                          <Badge tone={settle.tone}>{settle.label}</Badge>
                        </td>
                        <td className="tabular-nums admin-suborders-time-cell">
                          {formatDateTime(item.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {subOrderPaging && (
            <AdminPagination
              page={subOrderPage}
              pageSize={subOrderPaging.pageSize}
              totalItems={subOrderPaging.totalCount}
              totalPages={subOrderPaging.totalPages}
              loading={subOrdersRes.loading}
              onPageChange={setSubOrderPage}
              onPageSizeChange={(size) => { setSubOrderPage(1); setSubOrderPageSize(size); }}
              itemLabel="đơn con"
            />
          )}
        </Card>
      ) : (
        <Card>
          <div className="admin-revenue-wallet-history">
            <div>
              <h2>Lịch sử ghi có phí sàn</h2>
              <p>{fromDate || toDate ? "Các giao dịch theo ngày đã chọn" : "Tất cả giao dịch ghi có"}</p>
            </div>
            {wallet?.systemWalletId && !platformRevenueRes.error && (
              <div><span>Tổng ghi có trong kỳ</span><strong>{formatMoney(wallet.filteredCreditedAmount)}</strong></div>
            )}
          </div>

          <DataState
            loading={platformRevenueRes.loading}
            keepContentWhileLoading={Boolean(platformRevenueRes.data)}
            busy={platformRevenueRes.refreshing}
            error={platformRevenueRes.error}
            empty={walletItems.length === 0}
            emptyTitle={wallet?.systemWalletId ? "Chưa có giao dịch ghi có trong kỳ" : "Ví doanh thu chưa được khởi tạo"}
            onRetry={platformRevenueRes.reload}
          >
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ngày ghi có</th>
                    <th>Mã giao dịch</th>
                    <th>Đơn con</th>
                    <th className="text-right">Tiền ghi có</th>
                    <th className="text-right">Số dư trước → sau</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {walletItems.map((tx) => (
                    <tr key={tx.transactionId}>
                      <td className="tabular-nums admin-suborders-time-cell">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td>
                        <CopyableId id={tx.transactionId} />
                      </td>
                      <td>
                        {tx.subOrderId ? (
                          <button
                            type="button"
                            className="admin-suborders-code-btn mono"
                            onClick={() => openSubOrderModal(tx.subOrderId!)}
                          >
                            {tx.subOrderId.slice(0, 8)}…
                            <Icon name="externalLink" size={12} />
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="text-right tabular-nums">
                        <span className="admin-suborders-fee-amount">+{formatMoney(tx.amount)}</span>
                      </td>
                      <td className="text-right tabular-nums">
                        {formatMoney(tx.balanceBefore)} → <strong>{formatMoney(tx.balanceAfter)}</strong>
                      </td>
                      <td>
                        <TruncatedText text={tx.note ?? "Ghi có phí sàn"} label="Ghi chú" maxWidth={260} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DataState>

          {walletPaging && (
            <AdminPagination
              page={walletPage}
              pageSize={walletPaging.pageSize}
              totalItems={walletPaging.totalCount}
              totalPages={walletPaging.totalPages}
              loading={platformRevenueRes.loading}
              onPageChange={setWalletPage}
              onPageSizeChange={(size) => { setWalletPage(1); setWalletPageSize(size); }}
              itemLabel="giao dịch"
            />
          )}
        </Card>
      )}

      <AdminSubOrderTrackingModal
        open={selectedSubOrderId !== null}
        subOrderId={selectedSubOrderId}
        summaryHint={selectedSummary}
        onOpenSibling={openSubOrderModal}
        onClose={() => {
          setSelectedSubOrderId(null);
          setSelectedSummary(null);
        }}
      />
    </div>
  );
}

function AdminSubOrderTrackingModal({
  open,
  subOrderId,
  summaryHint,
  onOpenSibling,
  onClose,
}: {
  open: boolean;
  subOrderId: string | null;
  summaryHint: AdminSubOrderSummary | null;
  onOpenSibling: (id: string) => void;
  onClose: () => void;
}) {
  const [siblingOrderId, setSiblingOrderId] = useState<string | null>(null);
  const detailKey = open && subOrderId ? `admin-suborder-detail:${subOrderId}` : null;
  const breakdownKey = open && subOrderId ? `admin-suborder-breakdown:${subOrderId}` : null;
  const timelineKey = open && subOrderId ? `admin-suborder-timeline:${subOrderId}` : null;

  const detailRes = useApiResource(detailKey, (signal) =>
    subOrderRevenueService.getSubOrderDetail(subOrderId!, signal),
  );
  const breakdownRes = useApiResource(breakdownKey, (signal) =>
    subOrderRevenueService.getFinancialBreakdown(subOrderId!, signal),
  );
  const timelineRes = useApiResource(timelineKey, (signal) =>
    subOrderRevenueService.getShipmentTimeline(subOrderId!, signal),
  );

  const detail = detailRes.data;
  const breakdown = breakdownRes.data;
  const parentOrderId = detail?.orderId ?? summaryHint?.orderId ?? siblingOrderId;
  const parent = useApiResource(open && parentOrderId ? `admin-parent-order:${parentOrderId}` : null,
    (signal) => getOrderSubOrders(parentOrderId!, signal));

  function close() {
    setSiblingOrderId(null);
    onClose();
  }

  const timeline = timelineRes.data;
  const feeRes = useApiResource(open && subOrderId ? `admin-suborder-fee:${subOrderId}` : null, (signal) =>
    subOrderRevenueService.getPlatformRevenue({ subOrderId: subOrderId!, pageSize: 1 }, signal),
  );
  const displayNo = detail?.subOrderNo ?? breakdown?.subOrderNo ?? summaryHint?.subOrderNo ?? "";
  const displayStatus = detail?.status ?? breakdown?.status ?? summaryHint?.status ?? "";
  const displayPayment = detail?.paymentMethod ?? breakdown?.paymentMethod ?? summaryHint?.paymentMethod ?? "";
  const isSettled = breakdown?.isEscrowSettled ?? summaryHint?.isEscrowSettled ?? false;

  return (
    <Modal
      open={open}
      title={displayNo ? `Chi tiết đơn con ${displayNo}` : "Chi tiết đơn con"}
      onClose={close}
      size="lg"
      footer={
        <div className="admin-suborders-modal-footer">
          {detail?.trackingCode && (
            <Link
              href={`${ROUTES.admin.shipments}?code=${encodeURIComponent(detail.trackingCode)}`}
              className="button button-secondary button-small"
            >
              <Icon name="truck" size={14} />
              Mở trong Giả lập GHN
            </Link>
          )}
          <button type="button" className="button button-secondary button-small" onClick={close}>
            Đóng
          </button>
        </div>
      }
    >
      {parentOrderId && <section className="admin-parent-order" aria-label="Đơn tổng và các đơn con">
        {parent.error && <ErrorState cause={parent.error} onRetry={parent.reload} />}
        {parent.loading && !parent.data && <p role="status">Đang tải đơn tổng…</p>}
        {parent.data && <>
          <header className="admin-parent-order-header">
            <div>
              <h3>Đơn tổng {parent.data.orderNo}</h3>
              <p>{parent.data.subOrders.length} đơn con · {formatMoney(parent.data.totalAmount ?? null)}</p>
            </div>
            {parent.data.status && <Badge tone={operationsOrderStatusTone(parent.data.status)}>
              {statusLabel(ORDER_STATUS, parent.data.status)}
            </Badge>}
          </header>
          <ul className="admin-parent-order-list" aria-label="Các đơn con theo gian hàng">
            {parent.data.subOrders.map((item) => {
              const isCurrent = item.subOrderId === subOrderId;
              const shopName = item.shopName?.trim() || (item.sellerId ? `Gian hàng ${item.sellerId.slice(0, 8)}` : "Chưa có tên gian hàng");
              return <li key={item.subOrderId}>
                <button type="button" className="admin-parent-order-item" aria-current={isCurrent ? "true" : undefined}
                  onClick={() => {
                    if (isCurrent) return;
                    setSiblingOrderId(parentOrderId);
                    onOpenSibling(item.subOrderId);
                  }}>
                  <Icon name="store" size={18} />
                  <span className="admin-parent-order-item-copy">
                    <strong>{shopName}</strong>
                    <span>{item.subOrderNo} · {formatMoney(item.totalAmount)}</span>
                  </span>
                  <Badge tone={operationsOrderStatusTone(item.status)}>{statusLabel(SUB_ORDER_STATUS, item.status)}</Badge>
                  {isCurrent ? <span className="admin-parent-order-current">Đang xem</span> : <Icon name="arrow" size={16} />}
                </button>
              </li>;
            })}
          </ul>
        </>}
      </section>}
      {detailRes.loading && breakdownRes.loading && !detail && !breakdown ? (
        <NoData title="Đang tải chi tiết theo dõi SubOrder…" />
      ) : (
        <div className="admin-suborders-modal-stack">
          <div className="admin-suborders-head-strip">
            <div className="admin-suborders-badges">
              {displayStatus && (
                <Badge tone={operationsOrderStatusTone(displayStatus)}>
                  {statusLabel(SUB_ORDER_STATUS, displayStatus)}
                </Badge>
              )}
              {displayPayment && <Badge tone="indigo">{paymentLabel(displayPayment)}</Badge>}
              <Badge tone={isSettled ? "green" : "amber"}>
                {isSettled ? "Đã quyết toán đơn" : "Chưa quyết toán đơn"}
              </Badge>
            </div>
            <span className="admin-suborders-subtext">
              Tạo lúc: {formatDateTime(detail?.createdAt ?? summaryHint?.createdAt)}
            </span>
          </div>

          {displayStatus && (
            <OrderProgressStepper
              viewer="operations"
              status={displayStatus}
              orderNo={displayNo}
              createdAt={detail?.createdAt ?? summaryHint?.createdAt}
              shippedAt={detail?.shippedAt ?? summaryHint?.shippedAt}
              deliveredAt={detail?.deliveredAt ?? summaryHint?.deliveredAt}
              completedAt={breakdown?.completedAt ?? summaryHint?.completedAt}
            />
          )}

          {detail && (
            <div className="admin-suborders-kv-grid">
              <div className="info-row">
                <span>Mã đơn con</span>
                <strong><CopyableId id={detail.subOrderId} showFull /></strong>
              </div>
              <div className="info-row">
                <span>Mã đơn tổng</span>
                <strong><CopyableId id={detail.orderId} showFull /></strong>
              </div>
              <div className="info-row">
                <span>Gian hàng</span>
                <strong>{detail.shopName || summaryHint?.shopName || "—"}</strong>
              </div>
              <div className="info-row">
                <span>Mã vận đơn GHN</span>
                <strong className="mono">{detail.trackingCode ?? "Chưa tạo"}</strong>
              </div>
              <div className="info-row">
                <span>Mã người bán</span>
                <strong><CopyableId id={detail.sellerId} showFull /></strong>
              </div>
              <div className="info-row">
                <span>Mã người mua</span>
                <strong><CopyableId id={detail.buyerId} showFull /></strong>
              </div>
              <div className="info-row admin-suborders-kv-full">
                <span>Địa chỉ nhận hàng</span>
                <strong>
                  {detail.shippingAddress?.fullAddressText ||
                    [
                      detail.shippingAddress?.receiverName,
                      detail.contactPhone || detail.shippingAddress?.contactPhone,
                      detail.shippingAddress?.street,
                      detail.shippingAddress?.ward,
                      detail.shippingAddress?.district,
                      detail.shippingAddress?.province,
                    ]
                      .filter(Boolean)
                      .join(" · ") ||
                    "—"}
                </strong>
              </div>
            </div>
          )}

          {detail && detail.items.length > 0 && (
            <div className="admin-suborders-modal-block">
              <h3>Sản phẩm trong đơn con ({detail.items.length})</h3>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th>SKU</th>
                      <th className="text-right">SL</th>
                      <th className="text-right">Đơn giá</th>
                      <th className="text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((item) => (
                      <tr key={item.orderItemId}>
                        <td>
                          <strong>
                            <TruncatedText text={item.productName} label="Tên sản phẩm" maxWidth={240} />
                          </strong>
                        </td>
                        <td>
                          {item.skuCode ? <span className="mono">{item.skuCode}</span> : <CopyableId id={item.skuId} />}
                        </td>
                        <td className="text-right tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums">{formatMoney(item.unitPrice)}</td>
                        <td className="text-right tabular-nums">
                          <strong>{formatMoney(item.lineTotal)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="admin-suborders-modal-grid">
            <div className="admin-suborders-breakdown-card">
              <h3>Phân bổ tiền theo đơn</h3>
              {breakdown ? (
                <>
                  <div className="info-row">
                    <span>Tiền hàng gốc</span>
                    <strong className="tabular-nums">{formatMoney(breakdown.itemsAmount)}</strong>
                  </div>
                  {breakdown.productDiscountAmount > 0 && (
                    <div className="info-row">
                      <span>Giảm giá sản phẩm</span>
                      <strong className="tabular-nums">-{formatMoney(breakdown.productDiscountAmount)}</strong>
                    </div>
                  )}
                  {breakdown.shopDiscountAmount > 0 && (
                    <div className="info-row">
                      <span>Voucher của Shop</span>
                      <strong className="tabular-nums">-{formatMoney(breakdown.shopDiscountAmount)}</strong>
                    </div>
                  )}
                  {breakdown.systemDiscountAmount > 0 && (
                    <div className="info-row">
                      <span>Trợ giá Voucher Sàn</span>
                      <strong className="tabular-nums">-{formatMoney(breakdown.systemDiscountAmount)}</strong>
                    </div>
                  )}
                  <div className="info-row">
                    <span>Phí vận chuyển tính trên đơn</span>
                    <strong className="tabular-nums">{formatMoney(breakdown.shippingFeeAmount)}</strong>
                  </div>
                  <div className="info-row">
                    <span>Khách thanh toán (Tổng đơn)</span>
                    <strong className="tabular-nums">{formatMoney(breakdown.totalAmount)}</strong>
                  </div>
                  <div className="info-row admin-suborders-highlight-row">
                    <span>
                      Phí sàn tính trên đơn
                      {breakdown.platformFeePercent != null ? ` (${breakdown.platformFeePercent}%)` : ""}
                    </span>
                    <strong className="tabular-nums">{formatMoney(breakdown.platformFeeAmount)}</strong>
                  </div>
                  <div className="info-row">
                    <span>Phí đã ghi có vào ví sàn</span>
                    <strong className="tabular-nums">
                      {feeRes.error ? "Không tải được" : feeRes.loading ? "Đang tải…"
                        : feeRes.data?.totalTransactions ? formatMoney(feeRes.data.filteredCreditedAmount)
                        : "Chưa có giao dịch ghi có"}
                    </strong>
                  </div>
                  <div className="info-row admin-suborders-green-row">
                    <span>Tiền phân bổ cho seller</span>
                    <strong className="tabular-nums">{formatMoney(breakdown.sellerReceiveAmount)}</strong>
                  </div>
                </>
              ) : breakdownRes.error ? (
                <ErrorState cause={breakdownRes.error} operation="read" />
              ) : (
                <p className="admin-suborders-subtext">Đang tải phân rã tài chính…</p>
              )}
            </div>

            <div className="admin-suborders-breakdown-card">
              <ShipmentTimelineList
                viewer="operations"
                title="Hành trình giao hàng"
                events={timeline?.timeline ?? []}
                loading={timelineRes.loading}
                refreshing={timelineRes.loading}
                onRefresh={timelineRes.reload}
              />
              {timelineRes.error && (
                <p className="admin-suborders-subtext">
                  Chưa có hành trình vận đơn GHN hoặc đơn chưa bàn giao vận chuyển.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

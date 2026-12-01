"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { AdminPagination, Card, NoData } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { subOrderRevenueService } from "../finance/suborder-revenue.service";
import { getOrderCashFlow, getOrderSubOrders, getShippingExpenses, type CashFlowAmounts, type CashFlowFilter } from "./order-cash-flow.service";

const tabs = [
  { value: "overview", label: "Tổng quan" },
  { value: "history", label: "Lịch sử" },
  { value: "chart", label: "Biểu đồ" },
] as const;
const pageSize = 20;
const utcDay = (date: Date) => date.toISOString().slice(0, 10);
const eventTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const entryLabels: Record<string, [event: string, source: string, destination: string]> = {
  PurchaseDebit: ["Buyer thanh toán", "Ví buyer", "Ví giữ hộ"],
  DirectGatewayPayment: ["Buyer thanh toán qua Stripe", "Stripe", "Ví giữ hộ"],
  OrderPaymentAdjustmentDebit: ["Thu thêm cho đơn", "Ví buyer", "Ví giữ hộ"],
  OrderPaymentAdjustmentRefund: ["Hoàn chênh lệch đơn", "Ví giữ hộ", "Ví buyer"],
  EscrowCancellationRefund: ["Hoàn tiền giữ hộ", "Ví giữ hộ", "Ví buyer"],
  RefundCredit: ["Hoàn tiền đơn", "Nguồn hoàn tiền", "Ví buyer"],
  RefundFundRefund: ["Hoàn từ quỹ", "Quỹ hoàn tiền", "Ví buyer"],
  EscrowRelease: ["Trả seller", "Tiền giữ cho đơn", "Ví seller"],
  PlatformSubsidyCredit: ["Trợ giá trả seller", "Chi phí trợ giá sàn", "Ví seller"],
  PlatformFeeCredit: ["Ghi có phí sàn", "Tiền giữ cho đơn", "Ví doanh thu sàn"],
  OrderAllocation: ["Phân bổ khi quyết toán", "Ví giữ hộ và nguồn bổ sung", "Seller, sàn và GHN"],
};

const outgoingKinds = new Set([
  "OrderPaymentAdjustmentRefund", "EscrowCancellationRefund", "RefundCredit",
  "RefundFundRefund", "EscrowRelease", "PlatformSubsidyCredit",
]);
const incomingKinds = new Set([
  "PurchaseDebit", "DirectGatewayPayment", "OrderPaymentAdjustmentDebit", "PlatformFeeCredit",
]);

function initialFilter(): CashFlowFilter {
  const today = new Date(Date.now() + 7 * 3_600_000);
  const firstMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
  return { fromDate: utcDay(firstMonth), toDate: utcDay(today), bucket: "month" };
}

function orderUrl(id: string) {
  return `${ROUTES.admin.subOrders}?subOrderId=${encodeURIComponent(id)}`;
}

function OrderChildren({ orderId }: { orderId: string }) {
  const [expanded, setExpanded] = useState(false);
  const order = useApiResource(expanded ? `cash-flow-parent:${orderId}` : null, (signal) => getOrderSubOrders(orderId, signal));
  return <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary>Xem phân bổ theo đơn</summary>
    {order.error ? <ErrorState cause={order.error} operation="read" onRetry={order.reload} />
      : order.loading ? <p>Đang tải đơn…</p>
      : order.data && <div><strong>{order.data.orderNo}</strong><ul>
        {order.data.subOrders.map((sub) => <li key={sub.subOrderId}>
          <Link href={orderUrl(sub.subOrderId)}>{sub.subOrderNo}</Link>
          <dl className="cash-flow-breakdown">
            <div><dt>Tiền hàng</dt><dd>{formatMoney(sub.itemsAmount)}</dd></div>
            <div><dt>Ship</dt><dd>{formatMoney(sub.shippingFeeAmount)}</dd></div>
            <div><dt>Voucher sàn</dt><dd>{formatMoney(sub.systemDiscountAmount)}</dd></div>
            <div><dt>Buyer thanh toán theo đơn</dt><dd>{formatMoney(sub.totalAmount)}</dd></div>
            <div><dt>Phân bổ seller</dt><dd>{formatMoney(sub.sellerReceiveAmount)}</dd></div>
            <div><dt>Phí sàn theo đơn</dt><dd>{formatMoney(sub.platformFeeAmount)}</dd></div>
          </dl>
        </li>)}
      </ul></div>}
  </details>;
}

const actualSeries = [
  { key: "netPlatformRevenue", label: "Lãi sàn sau trợ giá", color: "#087c59" },
  { key: "platformFees", label: "Chiết khấu đã ghi có", color: "#7754c5" },
  { key: "sellerCredits", label: "Seller đã nhận", color: "#2868c5" },
  { key: "simulatedShipping", label: "Phí phải trả GHN", color: "#b45b10" },
  { key: "voucherFunding", label: "Sàn đã trợ giá", color: "#a63678" },
] as const;
const movementSeries = [
  { key: "buyerReceipts", label: "Buyer đã thanh toán", color: "#107d88" },
  { key: "buyerRefunds", label: "Đã hoàn buyer", color: "#bc4545" },
  { key: "sellerCredits", label: "Chuyển vào ví seller", color: "#2868c5" },
  { key: "platformFees", label: "Chuyển vào ví sàn", color: "#7754c5" },
  { key: "simulatedShipping", label: "Phân bổ cho GHN", color: "#b45b10" },
] as const;
const compactAmount = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

function CashFlowChart({ points, bucket, title, series }: {
  title: string;
  series: typeof actualSeries | typeof movementSeries;
  points: { period: string; amounts: CashFlowAmounts }[];
  bucket: CashFlowFilter["bucket"];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const active = points.find((point) => point.period === selected) ?? points.at(-1);
  if (!active) return <Card className="card-pad"><NoData title="Chưa có kỳ báo cáo" /></Card>;
  let max = 0;
  let min = 0;
  for (const { amounts } of points) {
    for (const { key } of series) {
      max = Math.max(max, amounts[key]);
      min = Math.min(min, amounts[key]);
    }
  }
  const span = max - min || 1;
  const x = (i: number) => points.length === 1 ? 330 : 72 + i * 516 / (points.length - 1);
  const y = (value: number) => 160 - (value - min) * 148 / span;
  const activeIndex = points.indexOf(active);
  const activeX = x(activeIndex);
  function label(date: string) {
    const [year, month, day] = date.split("-");
    if (bucket === "year") return year;
    if (bucket === "quarter") return `Q${Math.ceil(Number(month) / 3)}/${year}`;
    return bucket === "month" ? `${month}/${year}` : `${day}/${month}/${year}`;
  }

  return <Card className="card-pad cash-flow-chart">
    <header className="cash-flow-chart-heading">
      <h2>{title}</h2>
    </header>
    <svg viewBox="0 0 600 172" role="img" aria-label={title}>
      {[0, 1, 2, 3, 4].map((step) => {
        const row = 12 + step * 37;
        return <g key={step}>
          <line className="cash-flow-chart-grid" x1="72" x2="588" y1={row} y2={row} />
          {(max !== min || step === 4) && <text className="cash-flow-chart-text" x="64" y={row}
            textAnchor="end" dominantBaseline="middle">{compactAmount.format(max - step * (max - min) / 4)}</text>}
        </g>;
      })}
      {min < 0 && max > 0 && <line className="cash-flow-chart-zero" x1="72" x2="588" y1={y(0)} y2={y(0)} />}
      <line className="cash-flow-chart-guide" x1={activeX} x2={activeX} y1="12" y2="160" />
      {series.map(({ key, color }) => {
        const path = points.map((point, i) => {
          const end = y(point.amounts[key]);
          if (i === 0) return `M ${x(i)} ${end}`;
          const mid = (x(i - 1) + x(i)) / 2;
          return `C ${mid} ${y(points[i - 1].amounts[key])} ${mid} ${end} ${x(i)} ${end}`;
        }).join(" ");
        return <g key={key} opacity={highlight && highlight !== key ? 0.12 : 1}>
          <path d={path} className="cash-flow-chart-line" stroke={color} />
          <circle className="cash-flow-chart-marker" cx={activeX} cy={y(active.amounts[key])} r="4" fill={color} />
        </g>;
      })}
    </svg>
    {points.length > 1 && <div className="cash-flow-chart-range">
      <span>{label(points[0].period)}</span><span>{label(points[points.length - 1].period)}</span>
    </div>}
    <label>Kỳ đang xem <select className="select-field" value={active.period} onChange={(e) => setSelected(e.target.value)}>
      {points.map(({ period }) => <option key={period} value={period}>{label(period)}</option>)}
    </select></label>
    <dl className="cash-flow-chart-values">{series.map(({ key, label, color }) => <div key={key}>
      <dt><button type="button" aria-pressed={highlight === key} onClick={() => setHighlight(highlight === key ? null : key)}
        style={{ color, fontWeight: highlight === key ? 750 : 500 }}><span className="cash-flow-dot" style={{ backgroundColor: color }} />{label}</button></dt>
      <dd>{formatMoney(active.amounts[key])}</dd>
    </div>)}</dl>
  </Card>;
}

export function OrderCashFlowPanel() {
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("overview");
  const [filter, setFilter] = useState(initialFilter);
  const [rangeError, setRangeError] = useState("");
  const [walletPage, setWalletPage] = useState(1);
  const [shippingPage, setShippingPage] = useState(1);
  const key = `${filter.fromDate}:${filter.toDate}:${filter.bucket}`;
  const wallet = useApiResource(`order-cash-flow:${key}:${walletPage}`, (signal) => getOrderCashFlow(filter, walletPage, pageSize, signal));
  const shipping = useApiResource(`order-shipping-expense:${key}:${shippingPage}`, (signal) => getShippingExpenses(filter, shippingPage, pageSize, signal));
  const vouchers = useApiResource("cash-flow-platform-vouchers", (signal) => subOrderRevenueService.getRevenueSummary({}, signal));
  const totals = wallet.data?.totals;
  const otherShipping = shipping.data?.total;
  const extraPoints = new Map(shipping.data?.points.map((point) => [point.period, point]));
  const points = wallet.data?.points.map((point) => ({
    ...point,
    amounts: {
      ...point.amounts,
      totalExpense: point.amounts.totalExpense + (extraPoints.get(point.period)?.amount ?? 0),
      simulatedShipping: point.amounts.simulatedShipping + (extraPoints.get(point.period)?.amount ?? 0),
    },
  }));
  const metrics = [
    ["Tổng thu từ buyer", totals?.buyerReceipts, "Tiền thanh toán và thu thêm cho đơn qua Wallet hoặc Stripe."],
    ["Tổng hoàn và phân bổ", totals && otherShipping != null ? totals.totalExpense + otherShipping : null, "Tiền vào ví seller, hoàn buyer và phí dành cho GHN. Trợ giá đã nằm trong tiền seller."],
    ["Lãi/lỗ của sàn trong kỳ", totals?.netPlatformRevenue,
      "Chiết khấu thực ghi vào ví sàn, trừ voucher sàn đã tài trợ."],
    ["Seller đã nhận", totals?.sellerCredits, "Tiền quyết toán và trợ giá đã vào ví seller trong kỳ."],
    ["Phí phải trả GHN", totals && otherShipping != null ? totals.simulatedShipping + otherShipping : null, "Tính theo phí ship của các đơn con đã quyết toán."],
    ["Phí sàn đã ghi có", totals?.platformFees, "Tổng giao dịch ghi có thành công."],
    ["Trợ giá voucher đã quyết toán", totals == null ? undefined : -totals.voucherFunding, "Khoản chi của sàn trong kỳ."],
    ["Voucher sàn · toàn thời gian", vouchers.data?.platformVoucherDiscountAmount,
      vouchers.data?.platformVoucherBuyerCount != null && vouchers.data?.platformVoucherUseCount != null
        ? `${vouchers.data.platformVoucherBuyerCount} người dùng · ${vouchers.data.platformVoucherUseCount} lượt dùng` : "Tiền giảm đã dùng."],
  ] as const;

  const heldMetrics = [
    ["Phí ship buyer đã trả, đang giữ", shipping.data?.heldShipping, "Phí giao hàng của đơn trả trước đang chờ quyết toán."],
    ["Chiết khấu chờ ghi có", shipping.data?.heldPlatformFees, "Phần của sàn khi các đơn đang giữ được quyết toán."],
    ["Voucher chờ quyết toán", shipping.data?.heldVoucherFunding, "Phần sàn tài trợ cho các đơn đang giữ."],
    ["Dự kiến trả seller", shipping.data?.heldForSellers, "Phần seller của đơn đã thanh toán, đang chờ quyết toán."],
  ] as const;

  const wallets = [
    { title: "Số dư ròng ví hệ thống", balance: wallet.data?.platformNetRevenueBalance,
      hint: "Phí sàn đã ghi có trừ toàn bộ trợ giá đã quyết toán.", missing: "Chưa có dữ liệu số dư ròng." },
    { title: "Ví giữ hộ đơn hàng", balance: wallet.data?.orderEscrowBalance,
      hint: "Tiền buyer đã trả đang chờ phân bổ.", missing: "Chưa có dữ liệu giữ hộ." },
  ];

  return <div className="page-stack">
    <section className="journal-wallets" aria-label="Số dư ví hiện tại">
      {wallets.map(({ title, balance, hint, missing }, index) => <Card key={title}
        className={index === 0 ? "journal-wallet is-revenue" : "journal-wallet"}>
        <div className="journal-wallet-heading">
          <span className="journal-wallet-icon"><Icon name="wallet" size={22} /></span>
          <h2>{title}</h2>
        </div>
        {balance != null ? <>
          <p className={balance < 0 ? "journal-wallet-balance is-negative" : "journal-wallet-balance"}>{formatMoney(balance)}</p>
          <p className="journal-wallet-caption">{hint}</p>
        </> : <p className="journal-wallet-caption" role="status">
          {wallet.loading ? "Đang tải số dư…" : wallet.error ? "Không tải được số dư." : missing}
        </p>}
      </Card>)}
    </section>
    <Card className="card-pad">
      <form className="ops-filters cash-flow-filters" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const fromDate = String(values.get("fromDate"));
        const toDate = String(values.get("toDate"));
        const bucket = values.get("bucket") as CashFlowFilter["bucket"];
        if (fromDate > toDate) { setRangeError("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc."); return; }
        setRangeError("");
        setWalletPage(1);
        setShippingPage(1);
        setFilter({ fromDate, toDate, bucket });
      }}>
        <label>Từ ngày<input type="date" className="field" name="fromDate" min="2000-01-01" max="9998-12-31" required defaultValue={filter.fromDate} /></label>
        <label>Đến ngày<input type="date" className="field" name="toDate" min="2000-01-01" max="9998-12-30" required defaultValue={filter.toDate} /></label>
        <label>Gom theo<select className="select-field" name="bucket" defaultValue={filter.bucket}>
          <option value="day">Ngày</option><option value="month">Tháng</option>
          <option value="quarter">Quý</option><option value="year">Năm</option>
        </select></label>
        <button className="button button-primary">Áp dụng</button>
        <button type="button" className="button button-secondary" onClick={() => { wallet.reload(); shipping.reload(); vouchers.reload(); }}>Làm mới</button>
      </form>
      {rangeError && <p role="alert">{rangeError}</p>}
      <p>Bộ lọc áp dụng cho giao dịch và biểu đồ. Số dư ví và tiền chờ phân bổ được hiển thị tại thời điểm hiện tại.</p>
    </Card>
    <div className="journal-nav"><FluidChoiceBar options={tabs} value={tab} onChange={setTab} ariaLabel="Sổ dòng tiền" compact /></div>
    {wallet.error && <ErrorState cause={wallet.error} operation="read" onRetry={wallet.reload} />}
    {shipping.error && <ErrorState cause={shipping.error} operation="read" onRetry={shipping.reload} />}
    {tab === "overview" && <div role="tabpanel" aria-label="Tổng quan" className="page-stack">
      {([{ title: "Thu và phân bổ", items: metrics }, { title: "Tiền giữ hộ chờ phân bổ", items: heldMetrics }]).map(({ title, items }) =>
        <section key={title}><h2>{title}</h2><div className="journal-overview">
          {items.map(([label, amount, hint]) => <Card key={label} className="journal-kpi">
            <div><h3>{label}</h3><p className="journal-kpi-amount">{amount == null ? "—" : formatMoney(amount)}</p>
              <p className="journal-kpi-hint">{hint}</p></div>
          </Card>)}
        </div></section>)}
    </div>}
    {tab === "chart" && <section role="tabpanel" aria-label="Biểu đồ" className="cash-flow-chart-panel">
      {points && totals && otherShipping != null ? <div className="cash-flow-charts">
        <CashFlowChart title="Tiền thực tế theo kỳ" series={actualSeries} points={points} bucket={filter.bucket} />
        <CashFlowChart title="Tiền lưu chuyển theo kỳ" series={movementSeries} points={points} bucket={filter.bucket} />
      </div> : !wallet.error && !shipping.error && <p role="status">Đang tải biểu đồ…</p>}
    </section>}
    {tab === "history" && <section role="tabpanel" aria-label="Lịch sử" className="page-stack">
      <Card className="card-pad">
        <h2>Biến động qua Wallet</h2>
        {wallet.loading ? <p role="status">Đang tải…</p> : wallet.data && (
          wallet.data.entries.items.length ? <div className="table-scroll"><table className="data-table">
            <thead><tr><th>Thời điểm</th><th>Biến động</th><th>Nguồn → Đích</th><th>Số tiền</th><th>Đơn và đối chiếu</th></tr></thead>
            <tbody>{wallet.data.entries.items.map((row) => {
              const [label, source, destination] = entryLabels[row.kind] ?? [row.kind, "—", "—"];
              return <tr key={`${row.kind}:${row.id}`}>
                <td>{eventTime.format(new Date(row.occurredAt))}</td>
                <td>{label}<div><CopyableId id={row.id} /></div></td>
                <td>{source} → {destination}</td>
                <td>{outgoingKinds.has(row.kind) ? "−" : incomingKinds.has(row.kind) ? "+" : ""}{formatMoney(row.amount)}
                  {row.kind === "OrderAllocation" && <dl className="cash-flow-breakdown">
                    <div><dt>Seller</dt><dd>{row.sellerAmount > 0 ? "−" : ""}{formatMoney(row.sellerAmount)}</dd></div>
                    <div><dt>Phí sàn phân bổ</dt><dd>{formatMoney(row.platformFee)}</dd></div>
                    <div><dt>Phí phải trả GHN</dt><dd>{row.shipping > 0 ? "−" : ""}{formatMoney(row.shipping)}</dd></div>
                    <div><dt>Voucher</dt><dd>{row.voucher > 0 ? "−" : ""}{formatMoney(row.voucher)}</dd></div>
                  </dl>}
                  {row.escrowBefore != null && row.escrowAfter != null &&
                    <small className="cash-flow-balances">Giữ hộ của đơn: {formatMoney(row.escrowBefore)} → {formatMoney(row.escrowAfter)}</small>}
                  {row.balanceBefore != null && row.balanceAfter != null && row.balanceBefore !== row.balanceAfter &&
                    <small className="cash-flow-balances">Số dư ví: {formatMoney(row.balanceBefore)} → {formatMoney(row.balanceAfter)}</small>}
                </td>
                <td>{row.subOrderId ? <Link href={orderUrl(row.subOrderId)}>Mở đơn con</Link>
                  : row.orderId ? <OrderChildren orderId={row.orderId} />
                  : row.referenceId ? <CopyableId id={row.referenceId} /> : "—"}</td>
              </tr>;
            })}</tbody>
          </table></div> : <NoData title="Chưa có biến động trong kỳ" />
        )}
        {wallet.data && wallet.data.entries.pagination.totalPages > 1 && <AdminPagination
          page={walletPage} pageSize={pageSize} totalItems={wallet.data.entries.pagination.totalCount}
          totalPages={wallet.data.entries.pagination.totalPages} onPageChange={setWalletPage} itemLabel="dòng" />}
      </Card>
      <Card className="card-pad">
        <h2>Phí phải trả GHN · COD và đơn quyết toán cũ</h2>
        {shipping.loading ? <p role="status">Đang tải…</p> : shipping.data && (
          shipping.data.entries.items.length ? <div className="table-scroll"><table className="data-table">
            <thead><tr><th>Thời điểm</th><th>Nguồn → Đích</th><th>Phí ship</th><th>Đơn con</th></tr></thead>
            <tbody>{shipping.data.entries.items.map((row) => <tr key={row.subOrderId}>
              <td>{eventTime.format(new Date(row.occurredAt))}</td><td>{row.isCod ? "Chi phí COD của sàn" : "Phí ship theo đơn"} → GHN giả lập</td>
              <td>−{formatMoney(row.amount)}</td><td><Link href={orderUrl(row.subOrderId)}>{row.subOrderNo}</Link></td>
            </tr>)}</tbody>
          </table></div> : <NoData title="Chưa có khoản chi GHN trong kỳ" />
        )}
        {shipping.data && shipping.data.entries.pagination.totalPages > 1 && <AdminPagination
          page={shippingPage} pageSize={pageSize} totalItems={shipping.data.entries.pagination.totalCount}
          totalPages={shipping.data.entries.pagination.totalPages} onPageChange={setShippingPage} itemLabel="dòng" />}
      </Card>
    </section>}
  </div>;
}

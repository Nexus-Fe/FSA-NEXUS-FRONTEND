"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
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
  PlatformSubsidyCredit: ["Trợ giá trả seller", "Ngân sách voucher sàn", "Ví seller"],
  PlatformFeeCredit: ["Ghi có phí sàn", "Tiền giữ cho đơn", "Ví doanh thu sàn"],
  OrderAllocation: ["Phân bổ khi quyết toán", "Ví giữ hộ và nguồn bổ sung", "Seller, sàn và GHN"],
};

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

const series = [
  { key: "buyerReceipts", label: "Tổng thu", color: "var(--green)" },
  { key: "totalExpense", label: "Tổng chi", color: "var(--amber)" },
  { key: "netPlatformRevenue", label: "Thực nhận của sàn", color: "var(--primary)" },
] as const;
const compactAmount = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

function ExpenseChart({ totals, otherShipping }: { totals: CashFlowAmounts; otherShipping: number }) {
  const expenses = [
    { label: "Trả seller", amount: totals.sellerCredits, dx: 0, dy: -1, anchor: "middle" },
    { label: "Hoàn buyer", amount: totals.buyerRefunds, dx: Math.sqrt(3) / 2, dy: 0.5, anchor: "start" },
    { label: "Chi vận chuyển", amount: totals.simulatedShipping + otherShipping, dx: -Math.sqrt(3) / 2, dy: 0.5, anchor: "end" },
  ] as const;
  const max = Math.max(...expenses.map(({ amount }) => amount));
  const centerX = 165;
  const centerY = 112;
  const radius = 78;
  const axes = expenses.map(({ dx, dy }) => [centerX + dx * radius, centerY + dy * radius]);
  const markers = expenses.map(({ amount, dx, dy }) => [
    centerX + dx * radius * (amount / (max || 1)),
    centerY + dy * radius * (amount / (max || 1)),
  ]);
  const polygon = (vertices: number[][]) => vertices.map(([x, y]) => `${x},${y}`).join(" ");

  return <Card className="card-pad cash-flow-chart">
    <header className="cash-flow-chart-heading">
      <h2>So sánh các khoản chi</h2>
      <p>Tổng đã chi trong khoảng thời gian lọc</p>
    </header>
    <svg className="cash-flow-radar" viewBox="0 0 330 174" role="img" aria-label="Biểu đồ radar so sánh tiền trả seller, hoàn buyer và chi vận chuyển">
      {[0.25, 0.5, 0.75, 1].map((level) => <polygon key={level} className="cash-flow-chart-grid"
        points={polygon(expenses.map(({ dx, dy }) => [centerX + dx * radius * level, centerY + dy * radius * level]))} />)}
      {axes.map(([x, y], index) => <line key={expenses[index].label} className="cash-flow-chart-grid"
        x1={centerX} x2={x} y1={centerY} y2={y} />)}
      {max > 0 && <g className="cash-flow-radar-data">
        <polygon points={polygon(markers)} />
        {markers.map(([x, y], index) => <circle key={expenses[index].label} cx={x} cy={y} r="3.5" />)}
      </g>}
      {expenses.map(({ label, dx, dy, anchor }) => <text key={label} className="cash-flow-chart-text"
        x={centerX + dx * (radius + 9)} y={centerY + dy * (radius + 10)}
        textAnchor={anchor} dominantBaseline="middle">{label}</text>)}
    </svg>
    <dl className="cash-flow-chart-values">
      {expenses.map(({ label, amount }) => <div key={label}>
        <dt>{label}</dt><dd>{formatMoney(amount)}</dd>
      </div>)}
    </dl>
  </Card>;
}

function CashFlowChart({ points, bucket }: {
  points: { period: string; amounts: CashFlowAmounts }[];
  bucket: CashFlowFilter["bucket"];
}) {
  const [selected, setSelected] = useState<string | null>(null);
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
      <h2>Dòng tiền theo thời gian</h2>
      <p>Tổng thu, tổng chi và thực nhận của sàn</p>
    </header>
    <svg viewBox="0 0 600 172" role="img" aria-label="Biểu đồ đường tổng thu, tổng chi và thực nhận của sàn">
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
      {series.map(({ key, color }) => <polyline key={key} className="cash-flow-chart-line" stroke={color}
        points={points.map((point, i) => `${x(i)},${y(point.amounts[key])}`).join(" ")} />)}
      {series.map(({ key, color }) => <circle key={key} className="cash-flow-chart-marker"
        cx={activeX} cy={y(active.amounts[key])} r="4" fill={color} />)}
    </svg>
    {points.length > 1 && <div className="cash-flow-chart-range">
      <span>{label(points[0].period)}</span><span>{label(points[points.length - 1].period)}</span>
    </div>}
    <label>Kỳ đang xem <select className="select-field" value={active.period} onChange={(e) => setSelected(e.target.value)}>
      {points.map(({ period }) => <option key={period} value={period}>{label(period)}</option>)}
    </select></label>
    <dl className="cash-flow-chart-values">{series.map(({ key, label, color }) => <div key={key}>
      <dt><span className="cash-flow-dot" style={{ backgroundColor: color }} />{label}</dt>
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
      netPlatformRevenue: point.amounts.netPlatformRevenue - (extraPoints.get(point.period)?.codAmount ?? 0),
    },
  }));
  const metrics = [
    ["Tổng thu từ buyer", totals?.buyerReceipts, "Tiền thanh toán và thu thêm cho đơn qua Wallet hoặc Stripe."],
    ["Tổng chi cho đơn", totals && otherShipping != null ? totals.totalExpense + otherShipping : null, "Tiền vào ví seller, hoàn buyer và chi GHN giả lập. Trợ giá đã nằm trong tiền seller."],
    ["Thực nhận của sàn", totals && shipping.data ? totals.netPlatformRevenue - shipping.data.codTotal : null,
      "Phí đã ghi có trừ trợ giá và chi GHN giả lập cho COD."],
    ["Ví doanh thu hiện tại", wallet.data?.platformWalletBalance,
      wallet.data && wallet.data.platformWalletBalance == null ? "Chưa có ví doanh thu sàn." : "Số dư hiện tại của ví nhận phí sàn."],
    ["Ví giữ hộ hiện tại", wallet.data?.orderEscrowBalance, "Số dư giữ cho đơn hàng, gồm tiền hàng và ship chưa phân bổ."],
    ["Dự kiến trả seller", shipping.data?.heldForSellers, "Phần seller của đơn đã thanh toán, đang chờ quyết toán."],
    ["Đã chi GHN giả lập", totals && otherShipping != null ? totals.simulatedShipping + otherShipping : null, "Tính theo phí ship của các đơn con đã quyết toán."],
    ["Phí sàn đã ghi có", totals?.platformFees, "Tổng giao dịch ghi có thành công."],
    ["Voucher sàn · toàn thời gian", vouchers.data?.platformVoucherDiscountAmount,
      vouchers.data?.platformVoucherBuyerCount != null && vouchers.data?.platformVoucherUseCount != null
        ? `${vouchers.data.platformVoucherBuyerCount} người dùng · ${vouchers.data.platformVoucherUseCount} lượt dùng` : "Tiền giảm đã dùng."],
  ] as const;

  return <div className="page-stack">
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
      <p>Số dư ví và phần dự kiến trả seller tính tại thời điểm hiện tại. Các khoản thu, chi tính theo kỳ đã chọn.</p>
    </Card>
    <div className="journal-nav"><FluidChoiceBar options={tabs} value={tab} onChange={setTab} ariaLabel="Sổ dòng tiền" compact /></div>
    {wallet.error && <ErrorState cause={wallet.error} operation="read" onRetry={wallet.reload} />}
    {shipping.error && <ErrorState cause={shipping.error} operation="read" onRetry={shipping.reload} />}
    {tab === "overview" && <section role="tabpanel" aria-label="Tổng quan" className="journal-overview">
      {metrics.map(([label, amount, hint]) => <Card key={label} className="journal-kpi">
        <div><h2>{label}</h2><p className="journal-kpi-amount">{amount == null ? "—" : formatMoney(amount)}</p>
          <p className="journal-kpi-hint">{hint}</p></div>
      </Card>)}
    </section>}
    {tab === "chart" && <section role="tabpanel" aria-label="Biểu đồ" className="cash-flow-chart-panel">
      {points && totals && otherShipping != null ? <div className="cash-flow-charts">
        <ExpenseChart totals={totals} otherShipping={otherShipping} />
        <CashFlowChart points={points} bucket={filter.bucket} />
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
                <td>{formatMoney(row.amount)}
                  {row.kind === "OrderAllocation" && <dl className="cash-flow-breakdown">
                    <div><dt>Seller</dt><dd>{formatMoney(row.sellerAmount)}</dd></div>
                    <div><dt>Phí sàn phân bổ</dt><dd>{formatMoney(row.platformFee)}</dd></div>
                    <div><dt>Chi GHN giả lập</dt><dd>{formatMoney(row.shipping)}</dd></div>
                    <div><dt>Voucher</dt><dd>{formatMoney(row.voucher)}</dd></div>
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
        <h2>Chi GHN giả lập · COD và đơn quyết toán cũ</h2>
        {shipping.loading ? <p role="status">Đang tải…</p> : shipping.data && (
          shipping.data.entries.items.length ? <div className="table-scroll"><table className="data-table">
            <thead><tr><th>Thời điểm</th><th>Nguồn → Đích</th><th>Phí ship</th><th>Đơn con</th></tr></thead>
            <tbody>{shipping.data.entries.items.map((row) => <tr key={row.subOrderId}>
              <td>{eventTime.format(new Date(row.occurredAt))}</td><td>{row.isCod ? "Chi phí COD của sàn" : "Phí ship theo đơn"} → GHN giả lập</td>
              <td>{formatMoney(row.amount)}</td><td><Link href={orderUrl(row.subOrderId)}>{row.subOrderNo}</Link></td>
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

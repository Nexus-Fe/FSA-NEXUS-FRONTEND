"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { RegroupingBudgetBubbles, type BubbleMode } from "@/components/ui/RegroupingBudgetBubbles";
import { ResplittingDonutChart } from "@/components/ui/ResplittingDonutChart";
import { TimeSeriesChart } from "@/components/ui/TimeSeriesChart";
import {
  buildPlatformRevenueStructure,
  formatCompactVnd,
  type ChartMeasure,
  type DonutPart,
} from "@/components/ui/chart-math";
import { Icon } from "@/components/ui/Icon";
import { AdminPagination, Card, NoData } from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api/client";
import { auctionOrderService } from "@/features/auction/services/auction-order.service";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { subOrderRevenueService } from "../finance/suborder-revenue.service";
import {
  getOrderCashFlow,
  getOrderSubOrders,
  getShippingExpenses,
  type CashFlowAmounts,
  type CashFlowEntry,
  type CashFlowFilter,
} from "./order-cash-flow.service";

const tabs = [
  { value: "overview", label: "Tổng quan" },
  { value: "history", label: "Lịch sử" },
  { value: "chart", label: "Biểu đồ" },
] as const;

const chartViewOptions = [
  { value: "timeline", label: "Xu hướng" },
  { value: "structure", label: "Tỷ trọng" },
  { value: "bubbles", label: "Bong bóng" },
] as const;

type ChartView = (typeof chartViewOptions)[number]["value"];

const viewHints: Record<ChartView, string> = {
  timeline: "Mỗi cột là một kỳ trong bộ lọc. Bấm vào cột để xem chi tiết kỳ đó ở bảng bên dưới. Cột trên 0 ₫ là tiền vào, cột dưới 0 ₫ là tiền ra.",
  structure: "Vòng tròn cho biết mỗi khoản chiếm bao nhiêu % trong tổng. Bấm tên khoản để ẩn hoặc hiện. Chọn Chỉ cột đã chọn để xem riêng một kỳ.",
  bubbles: "Bong bóng càng to thì số tiền càng lớn. Bong bóng có viền nét đứt là tiền ra hoặc khoản bị trừ. Bấm bong bóng để xem số tiền.",
};
const pageSize = 20;
const utcDay = (date: Date) => date.toISOString().slice(0, 10);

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
  OrderAllocation: ["Phân bổ khi quyết toán", "Ví giữ hộ", "Ví seller, ví sàn và GHN"],
  SellerWithdrawal: ["Seller rút tiền", "Tiền hệ thống giữ", "Ngân hàng của seller"],
};

const outgoingKinds = new Set([
  "SellerWithdrawal",
  "OrderAllocation",
  "OrderPaymentAdjustmentRefund",
  "EscrowCancellationRefund",
  "RefundCredit",
  "RefundFundRefund",
  "EscrowRelease",
  "PlatformSubsidyCredit",
]);
const incomingKinds = new Set([
  "PurchaseDebit",
  "DirectGatewayPayment",
  "OrderPaymentAdjustmentDebit",
  "PlatformFeeCredit",
]);

function initialFilter(): CashFlowFilter {
  const today = new Date(Date.now() + 7 * 3_600_000);
  const firstMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
  return { fromDate: utcDay(firstMonth), toDate: utcDay(today), bucket: "month" };
}

function orderUrl(id: string) {
  return `${ROUTES.admin.subOrders}?subOrderId=${encodeURIComponent(id)}`;
}

function formatPeriodLabel(date: string, bucket: CashFlowFilter["bucket"]): { short: string; detail: string } {
  const [year, month, day] = date.split("-");
  if (bucket === "year") return { short: year, detail: `Năm ${year}` };
  if (bucket === "quarter") {
    const q = Math.ceil(Number(month) / 3);
    return { short: `Q${q}/${year.slice(-2)}`, detail: `Quý ${q}/${year}` };
  }
  if (bucket === "month") return { short: `${month}/${year.slice(-2)}`, detail: `Tháng ${month}/${year}` };
  return { short: `${day}/${month}`, detail: `${day}/${month}/${year}` };
}

type DetailScope = "period" | "group" | "all";

/** Sums the cash-flow amounts for one period, for the period's whole year, or for every period. */
function amountsForScope(
  points: { period: string; amounts: CashFlowAmounts }[],
  index: number,
  scope: DetailScope,
): CashFlowAmounts {
  const year = points[index].period.slice(0, 4);
  const list =
    scope === "all" ? points : scope === "group" ? points.filter((p) => p.period.startsWith(year)) : [points[index]];
  const total = { ...points[index].amounts };
  for (const key of Object.keys(total) as (keyof CashFlowAmounts)[]) {
    total[key] = list.reduce((sum, p) => sum + (p.amounts[key] ?? 0), 0);
  }
  return total;
}

function PeriodDetailSelect({
  points,
  bucket,
  activePeriod,
  detailScope,
  yearCount,
  yearText,
  onDetailScope,
  onSelectPeriod,
}: {
  points: { period: string }[];
  bucket: CashFlowFilter["bucket"];
  activePeriod: string;
  detailScope: DetailScope;
  yearCount: number;
  yearText: string;
  onDetailScope: (scope: DetailScope) => void;
  onSelectPeriod: (period: string) => void;
}) {
  return (
    <label className="cash-flow-period-picker">
      <span>Số liệu chi tiết của</span>
      <select
        className="select-field"
        value={detailScope === "period" ? activePeriod : detailScope}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "group" || v === "all") onDetailScope(v);
          else {
            onDetailScope("period");
            onSelectPeriod(v);
          }
        }}
      >
        {points.map(({ period }) => (
          <option key={period} value={period}>
            {formatPeriodLabel(period, bucket).detail}
          </option>
        ))}
        {yearCount > 1 && <option value="group">{yearText}</option>}
        <option value="all">{`Toàn bộ ${points.length} kỳ`}</option>
      </select>
    </label>
  );
}

function formatFlowDisplay(amount: number, mode: "in" | "out" | "net"): string {
  if (!Number.isFinite(amount) || amount === 0) return formatMoney(0);
  if (mode === "net") {
    return `${amount < 0 ? "−" : "+"}${formatMoney(Math.abs(amount))}`;
  }
  return `${mode === "out" ? "−" : "+"}${formatMoney(Math.abs(amount))}`;
}

function OrderChildren({ orderId, isAuction }: { orderId: string; isAuction: boolean }) {
  const order = useApiResource(`cash-flow-parent:${isAuction ? "auction" : "auto"}:${orderId}`, async (signal) => {
    if (isAuction) return { auction: await auctionOrderService.detail(orderId, signal) };
    try {
      return { standard: await getOrderSubOrders(orderId, signal) };
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      return { auction: await auctionOrderService.detail(orderId, signal) };
    }
  });
  if (order.error) return <ErrorState cause={order.error} operation="read" onRetry={order.reload} />;
  if (order.loading && !order.data) return <p role="status">Đang tải phân bổ theo đơn…</p>;
  const auction = order.data?.auction;
  const standard = order.data?.standard;
  if (auction) return <section>
    <h3><Link href={`${ROUTES.admin.subOrders}?auctionOrderId=${encodeURIComponent(auction.id)}`}>{auction.orderNo}</Link></h3>
    <dl className="cash-flow-modal-grid">
      <CashFlowFact label="Giá đặt của người mua" amount={auction.winningAmount} />
      <CashFlowFact label="Cọc áp dụng" amount={auction.depositAmount} />
      <CashFlowFact label="Phí giao hàng" amount={auction.shippingFeeAmount} tone="shipping" />
      <CashFlowFact label="Phân bổ seller" amount={auction.sellerReceiveAmount} tone="seller" />
      <CashFlowFact label="Phí sàn" amount={auction.platformFeeAmount} tone="platform" />
    </dl>
  </section>;
  return standard && <section>
    <h3>Đơn tổng {standard.orderNo}</h3>
    {standard.subOrders.map((sub) => <section className="cash-flow-order-section" key={sub.subOrderId}>
      <h4><Link href={orderUrl(sub.subOrderId)}>{sub.subOrderNo}</Link></h4>
      <dl className="cash-flow-modal-grid">
        <CashFlowFact label="Tiền hàng" amount={sub.itemsAmount} />
        <CashFlowFact label="Phí giao hàng" amount={sub.shippingFeeAmount} tone="shipping" />
        <CashFlowFact label="Giảm giá từ sàn" amount={sub.systemDiscountAmount} />
        <CashFlowFact label="Thanh toán theo đơn" amount={sub.totalAmount} />
        <CashFlowFact label="Phân bổ seller" amount={sub.sellerReceiveAmount} tone="seller" />
        <CashFlowFact label="Phí sàn" amount={sub.platformFeeAmount} tone="platform" />
      </dl>
    </section>)}
  </section>;
}

function CashFlowFact({ label, amount, tone }: { label: string; amount?: number | null; tone?: "seller" | "platform" | "shipping" }) {
  if (amount == null) return null;
  return <div data-tone={tone}><dt>{label}</dt><dd>{formatMoney(amount)}</dd></div>;
}

function CashFlowDetail({ row, isAuction, onClose }: { row: CashFlowEntry; isAuction: boolean; onClose: () => void }) {
  const [label, source, destination] = entryLabels[row.kind] ?? [row.kind, "—", "—"];
  const allocation = row.kind === "OrderAllocation";
  const isPayment = row.kind === "PurchaseDebit" || row.kind === "DirectGatewayPayment";
  const linkedOrder = isAuction && row.orderId && !isPayment
    ? `${ROUTES.admin.subOrders}?auctionOrderId=${encodeURIComponent(row.orderId)}`
    : row.subOrderId ? orderUrl(row.subOrderId) : null;
  return <Modal open title={label} size="lg" onClose={onClose}
    footer={<button type="button" className="button button-secondary" onClick={onClose}>Đóng</button>}>
    <div className="page-stack">
      <div><strong>{source} → {destination}</strong><div>{formatDateTimeVN(row.occurredAt)} · <CopyableId id={row.id} /></div></div>
      <dl className="cash-flow-modal-grid">
        <CashFlowFact label={allocation ? "Tiền rời ví giữ hộ" : "Tổng biến động"} amount={row.amount} />
        {row.additionalPaymentAmount != null && <>
          <CashFlowFact label="Tiền cọc đã chuyển vào giữ hộ" amount={row.depositAmount} />
          <CashFlowFact label="Buyer trả thêm" amount={row.additionalPaymentAmount} />
        </>}
        {allocation && <>
          <CashFlowFact label="Chuyển vào ví seller" amount={row.sellerAmount} tone="seller" />
          <CashFlowFact label="Chuyển vào ví sàn" amount={row.platformFee} tone="platform" />
          <CashFlowFact label="Phân bổ cho GHN" amount={row.shipping} tone="shipping" />
          <CashFlowFact label="Sàn tài trợ voucher" amount={row.voucher} />
        </>}
        <CashFlowFact label="Giữ hộ trước" amount={row.escrowBefore} />
        <CashFlowFact label="Giữ hộ sau" amount={row.escrowAfter} />
        {row.balanceBefore !== row.balanceAfter && <>
          <CashFlowFact label="Số dư ví giao dịch trước" amount={row.balanceBefore} />
          <CashFlowFact label="Số dư ví giao dịch sau" amount={row.balanceAfter} />
        </>}
      </dl>
      {linkedOrder && <Link className="button button-secondary" href={linkedOrder}>{isAuction ? "Mở đơn đấu giá" : "Mở đơn con"}</Link>}
      {row.orderId && isPayment && <OrderChildren orderId={row.orderId} isAuction={isAuction} />}
      {row.kind === "SellerWithdrawal" && <Link className="button button-secondary" href={ROUTES.admin.withdrawals}>Mở danh sách lệnh rút</Link>}
    </div>
  </Modal>;
}

type PlatformMeasureKey = "platformFees" | "voucherFunding" | "netPlatformRevenue";
const platformTimelineSeries: readonly ChartMeasure<PlatformMeasureKey>[] = [
  { key: "platformFees", label: "Phí sàn đã ghi có", color: "#0a7281", kind: "bar" },
  { key: "voucherFunding", label: "Trợ giá voucher sàn", color: "#d30005", kind: "bar" },
  { key: "netPlatformRevenue", label: "Lãi/lỗ ròng của sàn", color: "#007d48", kind: "line" },
];
const platformBubbleSeries = [
  { key: "platformFees", label: "Phí sàn đã ghi có", color: "#0a7281" },
  { key: "voucherFunding", label: "Trợ giá voucher sàn", color: "#d30005" },
] as const;

type MovementMeasureKey = "buyerReceipts" | "sellerCredits" | "platformFees" | "simulatedShipping" | "buyerRefunds";
const movementTimelineSeries: readonly ChartMeasure<MovementMeasureKey>[] = [
  { key: "buyerReceipts", label: "Buyer đã thanh toán", color: "#0a7281", kind: "bar" },
  { key: "sellerCredits", label: "Chuyển vào ví seller", color: "#d97706", kind: "bar" },
  { key: "platformFees", label: "Chuyển vào ví sàn", color: "#007d48", kind: "bar" },
  { key: "simulatedShipping", label: "Phân bổ cho GHN", color: "#2563eb", kind: "bar" },
  { key: "buyerRefunds", label: "Đã hoàn buyer", color: "#d30005", kind: "bar" },
];

type AllocationKey = "sellerCredits" | "platformFees" | "simulatedShipping" | "buyerRefunds";

function PlatformRevenueChartCard({
  points,
  bucket,
  view,
  selectedPeriod,
  onSelectPeriod,
  detailScope,
  onDetailScope,
  bubbleMode,
  onBubbleMode,
}: {
  points: { period: string; amounts: CashFlowAmounts }[];
  bucket: CashFlowFilter["bucket"];
  view: ChartView;
  selectedPeriod: string | null;
  onSelectPeriod: (period: string) => void;
  detailScope: DetailScope;
  onDetailScope: (scope: DetailScope) => void;
  bubbleMode: BubbleMode;
  onBubbleMode: (mode: BubbleMode) => void;
}) {
  const activeIndex = useMemo(() => {
    if (!points.length) return -1;
    const found = points.findIndex((p) => p.period === selectedPeriod);
    return found >= 0 ? found : points.length - 1;
  }, [points, selectedPeriod]);

  const chartPeriods = useMemo(
    () =>
      points.map((point) => {
        const formatted = formatPeriodLabel(point.period, bucket);
        return {
          label: formatted.short,
          detailLabel: formatted.detail,
          group: `Năm ${point.period.slice(0, 4)}`,
          amounts: {
            platformFees: point.amounts.platformFees,
            voucherFunding: -point.amounts.voucherFunding,
            netPlatformRevenue: point.amounts.netPlatformRevenue,
          },
        };
      }),
    [points, bucket],
  );

  if (activeIndex < 0) {
    return (
      <Card className="card-pad">
        <NoData title="Chưa có kỳ báo cáo" />
      </Card>
    );
  }

  const active = points[activeIndex];
  const shown = amountsForScope(points, activeIndex, detailScope);
  const yearCount = new Set(points.map((p) => p.period.slice(0, 4))).size;
  const yearText = `Cả năm ${active.period.slice(0, 4)}`;
  const scopeFees = shown.platformFees;
  const scopeSubsidy = shown.voucherFunding;
  const structure = buildPlatformRevenueStructure(scopeFees, scopeSubsidy);
  const scopeName =
    detailScope === "period"
      ? formatPeriodLabel(active.period, bucket).detail
      : detailScope === "group"
        ? yearText.toLowerCase()
        : "toàn khoảng lọc";

  return (
    <Card className="card-pad cash-flow-chart">
      <header className="cash-flow-chart-heading">
        <h2>Hiệu quả doanh thu sàn theo kỳ</h2>
        <small>Đối chiếu phí sàn thực thu với chi phí trợ giá voucher sàn (không trộn tiền hộ seller)</small>
      </header>

      <div className="chart-view" hidden={view !== "timeline"}><TimeSeriesChart
          periods={chartPeriods}
          series={platformTimelineSeries}
          label="Hiệu quả doanh thu sàn theo kỳ"
          selectedIndex={activeIndex}
          readoutScope={detailScope}
          onReadoutScopeChange={onDetailScope}
          onSelectIndex={(idx) => {
            if (points[idx]) onSelectPeriod(points[idx].period);
          }}
        /></div>

      <div className="chart-view" hidden={view !== "structure"}><ResplittingDonutChart
          parts={structure.parts}
          label={`Cơ cấu phí sàn và trợ giá (${scopeName})`}
          centerTitle={structure.centerTitle}
          centerTotal={structure.centerTotal}
          centerHint={structure.centerHint}
          note={
            structure.isLoss
              ? `Trong ${scopeName}, chi phí trợ giá vượt phí thu nên cơ cấu tính trên 100% tổng chi trợ giá.`
              : `Trong ${scopeName}, cơ cấu tách 100% phí sàn ghi có thành phần giữ lại và phần tài trợ voucher.`
          }
        /></div>

      <div className="chart-view" hidden={view !== "bubbles"}><RegroupingBudgetBubbles
          periods={chartPeriods}
          series={platformBubbleSeries}
          label="Phí sàn và trợ giá theo kỳ"
          mode={bubbleMode}
          onModeChange={onBubbleMode}
          onSelectPeriodIndex={(idx) => {
            if (points[idx]) {
              onSelectPeriod(points[idx].period);
              onDetailScope("period");
            }
          }}
        /></div>

      <PeriodDetailSelect
        points={points}
        bucket={bucket}
        activePeriod={active.period}
        detailScope={detailScope}
        yearCount={yearCount}
        yearText={yearText}
        onDetailScope={onDetailScope}
        onSelectPeriod={onSelectPeriod}
      />

      <dl className="cash-flow-chart-values">
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#0a7281" }} />Phí sàn đã ghi có</dt>
          <dd>{formatFlowDisplay(shown.platformFees, "in")}</dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#d30005" }} />Sàn đã trợ giá voucher</dt>
          <dd className={shown.voucherFunding > 0 ? "is-neg" : undefined}>
            {formatFlowDisplay(shown.voucherFunding, "out")}
          </dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#007d48" }} />Lãi/lỗ ròng của sàn</dt>
          <dd className={shown.netPlatformRevenue < 0 ? "is-neg" : "is-pos"}>
            {formatFlowDisplay(shown.netPlatformRevenue, "net")}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function CashFlowMovementChartCard({
  points,
  bucket,
  view,
  selectedPeriod,
  onSelectPeriod,
  detailScope,
  onDetailScope,
  bubbleMode,
  onBubbleMode,
}: {
  points: { period: string; amounts: CashFlowAmounts }[];
  bucket: CashFlowFilter["bucket"];
  view: ChartView;
  selectedPeriod: string | null;
  onSelectPeriod: (period: string) => void;
  detailScope: DetailScope;
  onDetailScope: (scope: DetailScope) => void;
  bubbleMode: BubbleMode;
  onBubbleMode: (mode: BubbleMode) => void;
}) {
  const activeIndex = useMemo(() => {
    if (!points.length) return -1;
    const found = points.findIndex((p) => p.period === selectedPeriod);
    return found >= 0 ? found : points.length - 1;
  }, [points, selectedPeriod]);

  const chartPeriods = useMemo(
    () =>
      points.map((point) => {
        const formatted = formatPeriodLabel(point.period, bucket);
        return {
          label: formatted.short,
          detailLabel: formatted.detail,
          group: `Năm ${point.period.slice(0, 4)}`,
          amounts: {
            buyerReceipts: point.amounts.buyerReceipts,
            sellerCredits: -point.amounts.sellerCredits,
            platformFees: -point.amounts.platformFees,
            simulatedShipping: -point.amounts.simulatedShipping,
            buyerRefunds: -point.amounts.buyerRefunds,
          },
        };
      }),
    [points, bucket],
  );

  if (activeIndex < 0) {
    return (
      <Card className="card-pad">
        <NoData title="Chưa có kỳ báo cáo" />
      </Card>
    );
  }

  const active = points[activeIndex];
  const shown = amountsForScope(points, activeIndex, detailScope);
  const yearCount = new Set(points.map((p) => p.period.slice(0, 4))).size;
  const yearText = `Cả năm ${active.period.slice(0, 4)}`;
  const sumKey = (key: keyof CashFlowAmounts) => shown[key] ?? 0;

  const scopeBuyerReceipts = sumKey("buyerReceipts");
  const allocationParts: DonutPart<AllocationKey>[] = [
    { key: "sellerCredits", label: "Chuyển vào ví seller", color: "#d97706", amount: sumKey("sellerCredits") },
    { key: "platformFees", label: "Chuyển vào ví sàn", color: "#007d48", amount: sumKey("platformFees") },
    { key: "simulatedShipping", label: "Phân bổ cho GHN", color: "#2563eb", amount: sumKey("simulatedShipping") },
    { key: "buyerRefunds", label: "Đã hoàn buyer", color: "#d30005", amount: sumKey("buyerRefunds") },
  ];
  const totalOutflow = allocationParts.reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  const scopeName =
    detailScope === "period"
      ? formatPeriodLabel(active.period, bucket).detail
      : detailScope === "group"
        ? yearText.toLowerCase()
        : "toàn khoảng lọc";

  return (
    <Card className="card-pad cash-flow-chart">
      <header className="cash-flow-chart-heading">
        <h2>Lưu chuyển & phân bổ đơn hàng theo kỳ</h2>
        <small>Cột trên 0 ₫ là tiền thu từ buyer; cột dưới 0 ₫ là tiền giải ngân cho seller, sàn, GHN và hoàn tiền</small>
      </header>

      <div className="chart-view" hidden={view !== "timeline"}><TimeSeriesChart
          periods={chartPeriods}
          series={movementTimelineSeries}
          label="Lưu chuyển và phân bổ đơn hàng theo kỳ"
          selectedIndex={activeIndex}
          readoutScope={detailScope}
          onReadoutScopeChange={onDetailScope}
          onSelectIndex={(idx) => {
            if (points[idx]) onSelectPeriod(points[idx].period);
          }}
        /></div>

      <div className="chart-view" hidden={view !== "structure"}><ResplittingDonutChart
          parts={allocationParts}
          label={`Cơ cấu phân bổ dòng tiền ra (${scopeName})`}
          centerTitle="Tổng hoàn & phân bổ"
          centerTotal={totalOutflow}
          centerHint={`Thu từ buyer: ${formatCompactVnd(scopeBuyerReceipts)}`}
          note={`Tỷ trọng 100% các khoản giải ngân/hoàn ra trong ${scopeName} (tiền chuyển seller đã gồm trợ giá voucher sàn).`}
        /></div>

      <div className="chart-view" hidden={view !== "bubbles"}><RegroupingBudgetBubbles
          periods={chartPeriods}
          series={movementTimelineSeries}
          label="Lưu chuyển tiền đơn hàng theo kỳ"
          mode={bubbleMode}
          onModeChange={onBubbleMode}
          onSelectPeriodIndex={(idx) => {
            if (points[idx]) {
              onSelectPeriod(points[idx].period);
              onDetailScope("period");
            }
          }}
        /></div>

      <PeriodDetailSelect
        points={points}
        bucket={bucket}
        activePeriod={active.period}
        detailScope={detailScope}
        yearCount={yearCount}
        yearText={yearText}
        onDetailScope={onDetailScope}
        onSelectPeriod={onSelectPeriod}
      />

      <dl className="cash-flow-chart-values">
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#0a7281" }} />Buyer đã thanh toán (thu vào)</dt>
          <dd>{formatFlowDisplay(shown.buyerReceipts, "in")}</dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#d97706" }} />Chuyển vào ví seller (gồm trợ giá)</dt>
          <dd className={shown.sellerCredits > 0 ? "is-neg" : undefined}>
            {formatFlowDisplay(shown.sellerCredits, "out")}
          </dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#007d48" }} />Chuyển vào ví doanh thu sàn</dt>
          <dd className={shown.platformFees > 0 ? "is-neg" : undefined}>
            {formatFlowDisplay(shown.platformFees, "out")}
          </dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#2563eb" }} />Phân bổ trả GHN</dt>
          <dd className={shown.simulatedShipping > 0 ? "is-neg" : undefined}>
            {formatFlowDisplay(shown.simulatedShipping, "out")}
          </dd>
        </div>
        <div>
          <dt><span className="cash-flow-dot" style={{ background: "#d30005" }} />Đã hoàn buyer</dt>
          <dd className={shown.buyerRefunds > 0 ? "is-neg" : undefined}>
            {formatFlowDisplay(shown.buyerRefunds, "out")}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

export function OrderCashFlowPanel() {
  const [chartView, setChartView] = useState<ChartView>("timeline");
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [detailScope, setDetailScope] = useState<DetailScope>("period");
  const [bubbleMode, setBubbleMode] = useState<BubbleMode>("period");

  function syncScope(next: DetailScope) {
    setDetailScope(next);
    if (next === "all") setBubbleMode("all");
    else if (next === "period") setBubbleMode("period");
  }

  function syncBubbleMode(next: BubbleMode) {
    setBubbleMode(next);
    if (next === "period") setDetailScope("period");
    else setDetailScope("all");
  }
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("overview");
  const [filter, setFilter] = useState(initialFilter);
  const [rangeError, setRangeError] = useState("");
  const [walletPage, setWalletPage] = useState(1);
  const [selectedMovement, setSelectedMovement] = useState<CashFlowEntry | null>(null);
  const [shippingPage, setShippingPage] = useState(1);
  const key = `${filter.fromDate}:${filter.toDate}:${filter.bucket}`;
  const wallet = useApiResource(
    `order-cash-flow:${key}:${walletPage}`,
    (signal) => getOrderCashFlow(filter, walletPage, pageSize, signal),
    { keepPreviousData: true },
  );
  const shipping = useApiResource(
    `order-shipping-expense:${key}:${shippingPage}`,
    (signal) => getShippingExpenses(filter, shippingPage, pageSize, signal),
    { keepPreviousData: true },
  );
  const vouchers = useApiResource("cash-flow-platform-vouchers", (signal) =>
    subOrderRevenueService.getRevenueSummary({}, signal),
  );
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
    [
      "Tổng hoàn và phân bổ",
      totals && otherShipping != null ? totals.totalExpense + otherShipping : null,
      "Tiền vào ví seller, hoàn buyer và phí dành cho GHN. Trợ giá đã nằm trong tiền seller.",
    ],
    [
      "Lãi/lỗ của sàn trong kỳ",
      totals?.netPlatformRevenue,
      "Chiết khấu thực ghi vào ví sàn, trừ voucher sàn đã tài trợ.",
    ],
    ["Seller đã nhận", totals?.sellerCredits, "Tiền quyết toán và trợ giá đã vào ví seller trong kỳ."],
    [
      "Phí phải trả GHN",
      totals && otherShipping != null ? totals.simulatedShipping + otherShipping : null,
      "Tính theo phí ship của các đơn con đã quyết toán.",
    ],
    ["Seller đã rút về ngân hàng", totals?.sellerWithdrawals, "Chỉ tính lệnh đã xác nhận chuyển thành công."],
    ["Phí sàn đã ghi có", totals?.platformFees, "Tổng giao dịch ghi có thành công."],
    [
      "Trợ giá voucher đã quyết toán",
      totals == null ? undefined : -totals.voucherFunding,
      "Khoản chi của sàn trong kỳ.",
    ],
    [
      "Voucher sàn · toàn thời gian",
      vouchers.data?.platformVoucherDiscountAmount,
      vouchers.data?.platformVoucherBuyerCount != null && vouchers.data?.platformVoucherUseCount != null
        ? `${vouchers.data.platformVoucherBuyerCount} người dùng · ${vouchers.data.platformVoucherUseCount} lượt dùng`
        : "Tiền giảm đã dùng.",
    ],
  ] as const;

  const heldMetrics = [
    ["Phí ship buyer đã trả, đang giữ", shipping.data?.heldShipping, "Phí giao hàng của đơn trả trước đang chờ quyết toán."],
    ["Chiết khấu chờ ghi có", shipping.data?.heldPlatformFees, "Phần của sàn khi các đơn đang giữ được quyết toán."],
    ["Voucher chờ quyết toán", shipping.data?.heldVoucherFunding, "Phần sàn tài trợ cho các đơn đang giữ."],
    ["Dự kiến trả seller", shipping.data?.heldForSellers, "Phần seller của đơn đã thanh toán, đang chờ quyết toán."],
  ] as const;

  const wallets = [
    {
      title: "Doanh thu ròng của sàn",
      balance: wallet.data?.platformNetRevenueBalance,
      hint: "Phí sàn đã ghi có trừ toàn bộ trợ giá đã quyết toán.",
      missing: "Chưa có dữ liệu số dư ròng.",
    },
    {
      title: "Tiền hệ thống đang giữ",
      balance: wallet.data?.custodyBalance,
      hint: "Gồm số dư các ví, tiền giữ hộ và lệnh rút đang chờ xác nhận. Khoản đã chuyển thành công được trừ khỏi số này.",
      missing: "Chưa có dữ liệu tiền đang giữ.",
    },
    {
      title: "Ví giữ hộ đơn hàng",
      balance: wallet.data?.orderEscrowBalance,
      hint: "Tiền buyer đã trả đang chờ phân bổ.",
      missing: "Chưa có dữ liệu giữ hộ.",
    },
  ];

  return (
    <div className="page-stack">
      <section className="journal-wallets" aria-label="Số dư ví hiện tại">
        {wallets.map(({ title, balance, hint, missing }, index) => (
          <Card
            key={title}
            className={index === 0 ? "journal-wallet is-revenue" : "journal-wallet"}
          >
            <div className="journal-wallet-heading">
              <span className="journal-wallet-icon">
                <Icon name="wallet" size={22} />
              </span>
              <h2>{title}</h2>
            </div>
            {balance != null ? (
              <>
                <p className={balance < 0 ? "journal-wallet-balance is-negative" : "journal-wallet-balance"}>
                  {formatMoney(balance)}
                </p>
                <p className="journal-wallet-caption">{hint}</p>
              </>
            ) : (
              <p className="journal-wallet-caption" role="status">
                {wallet.loading ? "Đang tải số dư…" : wallet.error ? "Không tải được số dư." : missing}
              </p>
            )}
          </Card>
        ))}
      </section>

      <Card className="card-pad">
        <form
          className="ops-filters cash-flow-filters"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            const fromDate = String(values.get("fromDate"));
            const toDate = String(values.get("toDate"));
            const bucket = values.get("bucket") as CashFlowFilter["bucket"];
            if (fromDate > toDate) {
              setRangeError("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.");
              return;
            }
            setRangeError("");
            setWalletPage(1);
            setShippingPage(1);
            setSelectedPeriod(null);
            syncScope("period");
            setFilter({ fromDate, toDate, bucket });
          }}
        >
          <label>
            Từ ngày
            <input
              type="date"
              className="field"
              name="fromDate"
              min="2000-01-01"
              max="9998-12-31"
              required
              defaultValue={filter.fromDate}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              className="field"
              name="toDate"
              min="2000-01-01"
              max="9998-12-30"
              required
              defaultValue={filter.toDate}
            />
          </label>
          <label>
            Gom theo
            <select className="select-field" name="bucket" defaultValue={filter.bucket}>
              <option value="day">Ngày</option>
              <option value="month">Tháng</option>
              <option value="quarter">Quý</option>
              <option value="year">Năm</option>
            </select>
          </label>
          <button className="button button-primary">Áp dụng</button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              wallet.reload();
              shipping.reload();
              vouchers.reload();
            }}
          >
            Làm mới
          </button>
        </form>
        {rangeError && <p role="alert">{rangeError}</p>}
        <p>
          Bộ lọc áp dụng cho giao dịch và biểu đồ. Số dư ví và tiền chờ phân bổ được hiển thị tại thời điểm hiện tại.
        </p>
      </Card>

      <div className="journal-nav">
        <FluidChoiceBar options={tabs} value={tab} onChange={setTab} ariaLabel="Sổ dòng tiền" compact />
      </div>

      {wallet.error && <ErrorState cause={wallet.error} operation="read" onRetry={wallet.reload} />}
      {shipping.error && <ErrorState cause={shipping.error} operation="read" onRetry={shipping.reload} />}

      {tab === "overview" && (
        <div role="tabpanel" aria-label="Tổng quan" className="page-stack">
          {([
            { title: "Thu và phân bổ", items: metrics },
            { title: "Tiền giữ hộ chờ phân bổ", items: heldMetrics },
          ] as const).map(({ title, items }) => (
            <section key={title}>
              <h2>{title}</h2>
              <div className="journal-overview">
                {items.map(([label, amount, hint]) => (
                  <Card key={label} className="journal-kpi">
                    <div>
                      <h3>{label}</h3>
                      <p className="journal-kpi-amount">{amount == null ? "—" : formatMoney(amount)}</p>
                      <p className="journal-kpi-hint">{hint}</p>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === "chart" && (
        <section role="tabpanel" aria-label="Biểu đồ" className="cash-flow-chart-panel">
          {points && totals && otherShipping != null ? (
            <>
              <div className="cash-flow-chart-switch">
                <div className="chart-control">
                <span className="chart-control-label">Kiểu biểu đồ</span>
                <FluidChoiceBar
                  options={chartViewOptions}
                  value={chartView}
                  onChange={setChartView}
                  ariaLabel="Kiểu biểu đồ dòng tiền"
                  mode="filter"
                  compact
                />
                </div>
                {chartView === "structure" && (
                  <div className="chart-control">
                  <span className="chart-control-label">Tỷ trọng tính theo</span>
                  <FluidChoiceBar
                    options={[
                      { value: "all", label: "Cả giai đoạn" },
                      ...(new Set(points?.map((p) => p.period.slice(0, 4))).size > 1 ? [{ value: "group" as const, label: "Cả năm" }] : []),
                      { value: "period", label: "Chỉ cột đã chọn" },
                    ]}
                    value={detailScope}
                    onChange={syncScope}
                    ariaLabel="Phạm vi tính cơ cấu"
                    mode="filter"
                    compact
                  />
                  </div>
                )}
              </div>
              <p className="chart-hint cash-flow-hint" role="note">{viewHints[chartView]}</p>
              <div className="cash-flow-charts">
                <PlatformRevenueChartCard
                  points={points}
                  bucket={filter.bucket}
                  view={chartView}
                  selectedPeriod={selectedPeriod}
                  onSelectPeriod={setSelectedPeriod}
                  detailScope={detailScope}
                  onDetailScope={syncScope}
                  bubbleMode={bubbleMode}
                  onBubbleMode={syncBubbleMode}
                />
                <CashFlowMovementChartCard
                  points={points}
                  bucket={filter.bucket}
                  view={chartView}
                  selectedPeriod={selectedPeriod}
                  onSelectPeriod={setSelectedPeriod}
                  detailScope={detailScope}
                  onDetailScope={syncScope}
                  bubbleMode={bubbleMode}
                  onBubbleMode={syncBubbleMode}
                />
              </div>
            </>
          ) : (
            !wallet.error && !shipping.error && <p role="status">Đang tải biểu đồ…</p>
          )}
        </section>
      )}

      {tab === "history" && (
        <section role="tabpanel" aria-label="Lịch sử" className="page-stack">
          <Card className="card-pad">
            <h2>Biến động qua Wallet</h2>
            {selectedMovement && <CashFlowDetail
              row={selectedMovement}
              isAuction={Boolean(selectedMovement.orderId && (
                (selectedMovement.depositAmount ?? 0) > 0 ||
                selectedMovement.kind === "AuctionDepositRefund" ||
                selectedMovement.orderId === selectedMovement.subOrderId ||
                wallet.data?.entries.items.some((entry) =>
                  entry.kind === "OrderAllocation" && entry.orderId === selectedMovement.orderId && entry.subOrderId === entry.orderId)
              ))}
              onClose={() => setSelectedMovement(null)}
            />}
            {wallet.loading && !wallet.data ? (
              <p role="status">Đang tải…</p>
            ) : (
              wallet.data &&
              (wallet.data.entries.items.length ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Thời điểm</th>
                        <th>Biến động</th>
                        <th>Nguồn → Đích</th>
                        <th>Số tiền</th>
                        <th>Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wallet.data.entries.items.map((row) => {
                        const [label, source, destination] = entryLabels[row.kind] ?? [row.kind, "—", "—"];
                        return (
                          <tr key={`${row.kind}:${row.id}`}>
                            <td>{formatDateTimeVN(row.occurredAt)}</td>
                            <td>
                              {label}
                              <div><CopyableId id={row.id} /></div>
                            </td>
                            <td>{source} → {destination}</td>
                            <td>
                              {outgoingKinds.has(row.kind) ? "−" : incomingKinds.has(row.kind) ? "+" : ""}
                              {formatMoney(row.amount)}
                            </td>
                            <td>
                              <button type="button" className="button button-secondary button-small" onClick={() => setSelectedMovement(row)}>
                                Xem chi tiết
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <NoData title="Chưa có biến động trong kỳ" />
              ))
            )}
            {wallet.data && wallet.data.entries.pagination.totalPages > 1 && (
              <AdminPagination
                page={walletPage}
                pageSize={pageSize}
                totalItems={wallet.data.entries.pagination.totalCount}
                totalPages={wallet.data.entries.pagination.totalPages}
                loading={wallet.loading}
                onPageChange={setWalletPage}
                itemLabel="dòng"
              />
            )}
          </Card>

          <Card className="card-pad">
            <h2>Phí phải trả GHN · COD và đơn quyết toán cũ</h2>
            {shipping.loading && !shipping.data ? (
              <p role="status">Đang tải…</p>
            ) : (
              shipping.data &&
              (shipping.data.entries.items.length ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Thời điểm</th>
                        <th>Nguồn → Đích</th>
                        <th>Phí ship</th>
                        <th>Đơn con</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shipping.data.entries.items.map((row) => (
                        <tr key={row.subOrderId}>
                          <td>{formatDateTimeVN(row.occurredAt)}</td>
                          <td>{row.isCod ? "Chi phí COD của sàn" : "Phí ship theo đơn"} → GHN giả lập</td>
                          <td>−{formatMoney(row.amount)}</td>
                          <td><Link href={orderUrl(row.subOrderId)}>{row.subOrderNo}</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <NoData title="Chưa có khoản chi GHN trong kỳ" />
              ))
            )}
            {shipping.data && shipping.data.entries.pagination.totalPages > 1 && (
              <AdminPagination
                page={shippingPage}
                pageSize={pageSize}
                totalItems={shipping.data.entries.pagination.totalCount}
                totalPages={shipping.data.entries.pagination.totalPages}
                loading={shipping.loading}
                onPageChange={setShippingPage}
                itemLabel="dòng"
              />
            )}
          </Card>
        </section>
      )}
    </div>
  );
}

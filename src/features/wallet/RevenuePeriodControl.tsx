// Lucian UX/UI Prompt #047 · Adapted to Nexus Editorial Monochrome System
"use client";

import { useMemo, useState } from "react";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { RegroupingBudgetBubbles, type BubbleMode } from "@/components/ui/RegroupingBudgetBubbles";
import { ResplittingDonutChart } from "@/components/ui/ResplittingDonutChart";
import { TimeSeriesChart } from "@/components/ui/TimeSeriesChart";
import {
  buildSellerRevenuePeriods,
  buildSellerStructureParts,
  type ChartMeasure,
  type SellerChartKey,
} from "@/components/ui/chart-math";
import type { RevenueAmounts, RevenueRow } from "./services/seller-revenue.service";
import "./revenue-period-control.css";

export type RevenuePeriod = "7" | "30" | "90" | "all";
type ChartView = "timeline" | "structure" | "bubbles";

const periods = [
  { value: "7", label: "7 ngày" },
  { value: "30", label: "30 ngày" },
  { value: "90", label: "90 ngày" },
  { value: "all", label: "Tất cả thời gian" },
] as const;

const chartViews = [
  { value: "timeline", label: "Xu hướng" },
  { value: "structure", label: "Tỷ trọng" },
  { value: "bubbles", label: "Bong bóng" },
] as const;

export const revenueSeries = [
  { key: "gross", label: "Tổng thu trước giảm trừ", direction: "credit", color: "#0a7281" },
  { key: "productDiscount", label: "Voucher sản phẩm", direction: "debit", color: "#d30005" },
  { key: "shopDiscount", label: "Mã giảm giá của shop", direction: "debit", color: "#d97706" },
  { key: "fee", label: "Phí sàn", direction: "debit", color: "#475569" },
  { key: "net", label: "Thực nhận", direction: "credit", color: "#007d48" },
] as const satisfies ReadonlyArray<{
  key: keyof RevenueAmounts;
  label: string;
  direction: "credit" | "debit";
  color: string;
}>;

const timelineSeries: readonly ChartMeasure<SellerChartKey>[] = [
  { key: "gross", label: "Tổng thu trước giảm trừ", color: "#0a7281", kind: "bar" },
  { key: "fee", label: "Phí sàn", color: "#475569", kind: "bar" },
  { key: "shopDiscount", label: "Mã giảm giá của shop", color: "#d97706", kind: "bar" },
  { key: "productDiscount", label: "Voucher sản phẩm", color: "#d30005", kind: "bar" },
  { key: "net", label: "Thực nhận (ròng)", color: "#007d48", kind: "line" },
];

/** Excludes `net` so bubble group sums equal `gross - deductions = net` without double-counting. */
const bubbleSeries = [
  { key: "gross", label: "Tổng thu trước giảm trừ", color: "#0a7281" },
  { key: "fee", label: "Phí sàn", color: "#475569" },
  { key: "shopDiscount", label: "Mã giảm giá của shop", color: "#d97706" },
  { key: "productDiscount", label: "Voucher sản phẩm", color: "#d30005" },
] as const;

const viewHints: Record<ChartView, string> = {
  timeline: "Mỗi cột là một ngày, tuần hoặc tháng. Bấm vào cột để xem chi tiết kỳ đó. Cột trên 0 ₫ là tiền thu, cột dưới 0 ₫ là khoản bị trừ, đường xanh là tiền thực nhận.",
  structure: "Vòng tròn cho biết mỗi khoản chiếm bao nhiêu % trong tổng thu. Bấm tên khoản bên dưới để ẩn hoặc hiện khoản đó. Chọn Chỉ cột đã chọn để xem riêng một kỳ.",
  bubbles: "Bong bóng càng to thì số tiền càng lớn. Bong bóng có viền nét đứt là khoản bị trừ. Bấm bong bóng để xem số tiền.",
};

const percentage = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });

type StructureScope = "all" | "group" | "period";

export function RevenuePeriodControl({
  period,
  onChange,
  rows,
  now,
}: {
  period: RevenuePeriod;
  onChange: (period: RevenuePeriod) => void;
  rows: RevenueRow[];
  now: number;
}) {
  const [view, setView] = useState<ChartView>("timeline");
  const [scope, setScope] = useState<StructureScope>("all");
  const [bubbleMode, setBubbleMode] = useState<BubbleMode>("period");
  const [picked, setPicked] = useState<{ period: RevenuePeriod; index: number } | null>(null);
  const data = useMemo(() => buildSellerRevenuePeriods(rows, period, now), [rows, period, now]);

  // A pick only counts for the preset it was made under and while that bucket still exists.
  const selectedIndex =
    data.length === 0
      ? null
      : picked && picked.period === period && picked.index < data.length
        ? picked.index
        : data.length - 1;
  const hasGroups = useMemo(
    () => new Set(data.map((item) => item.group).filter(Boolean)).size > 1,
    [data],
  );
  const effectiveScope: StructureScope = scope === "group" && !hasGroups ? "all" : scope;
  const anchorIndex = selectedIndex ?? Math.max(0, data.length - 1);
  const anchorGroup = data[anchorIndex]?.group;

  function syncScope(next: StructureScope) {
    setScope(next);
    if (next === "all") setBubbleMode("all");
    else if (next === "period") setBubbleMode("period");
  }

  function syncBubbleMode(next: BubbleMode) {
    setBubbleMode(next);
    if (next === "period") setScope("period");
    else setScope("all");
  }

  const structure = useMemo(() => {
    const slice =
      effectiveScope === "period" && selectedIndex !== null
        ? [data[selectedIndex]]
        : effectiveScope === "group" && anchorGroup
          ? data.filter((item) => item.group === anchorGroup)
          : data;
    return buildSellerStructureParts(slice);
  }, [data, effectiveScope, selectedIndex, anchorGroup]);

  const scopeName =
    effectiveScope === "period" && selectedIndex !== null
      ? data[selectedIndex].detailLabel ?? data[selectedIndex].label
      : effectiveScope === "group" && anchorGroup
        ? anchorGroup.toLowerCase()
        : "toàn kỳ đang lọc";

  const netRatioHint =
    structure.grossTotal > 0
      ? `Thực nhận ${percentage.format(Math.min(1, structure.netTotal / structure.grossTotal))} tổng thu`
      : "Chưa có đơn hoàn tất trong kỳ";

  return (
    <section className="seller-revenue-chart" aria-label="Biểu đồ doanh thu theo kỳ">
      <header className="seller-revenue-chart-header">
        <div className="seller-revenue-chart-title">
          <h3>Doanh thu theo kỳ</h3>
          <small>Theo dõi tiền thu, các khoản bị trừ và tiền thực nhận của shop</small>
        </div>
        <div className="seller-revenue-chart-controls">
          <div className="chart-control">
            <span className="chart-control-label" id="rev-period-label">Khoảng thời gian</span>
          <FluidChoiceBar
            options={periods}
            value={period}
            onChange={onChange}
            ariaLabel="Kỳ báo cáo"
            mode="filter"
            compact
          />
          </div>
          <span className="chart-control-divider" aria-hidden="true" />
          <div className="chart-control">
            <span className="chart-control-label">Kiểu biểu đồ</span>
          <FluidChoiceBar
            options={chartViews}
            value={view}
            onChange={setView}
            ariaLabel="Kiểu biểu đồ doanh thu"
            mode="filter"
            compact
          />
          </div>
          {view === "structure" && (
            <div className="chart-control">
              <span className="chart-control-label">Tỷ trọng tính theo</span>
            <FluidChoiceBar
              options={[
                { value: "all", label: "Cả giai đoạn" },
                ...(hasGroups ? [{ value: "group" as const, label: "Cả năm" }] : []),
                { value: "period", label: "Chỉ cột đã chọn" },
              ]}
              value={effectiveScope}
              onChange={syncScope}
              ariaLabel="Phạm vi tính cơ cấu"
              mode="filter"
              compact
            />
            </div>
          )}
        </div>
      </header>

      <p className="chart-hint" role="note">{viewHints[view]}</p>

      <div className="chart-view" hidden={view !== "timeline"}>
        <TimeSeriesChart
          periods={data}
          series={timelineSeries}
          label="Biểu đồ doanh thu và thực nhận theo kỳ"
          selectedIndex={selectedIndex}
          readoutScope={effectiveScope}
          onReadoutScopeChange={syncScope}
          onSelectIndex={(index) => setPicked({ period, index })}
        />
      </div>

      <div className="chart-view" hidden={view !== "structure"}>
        <ResplittingDonutChart
          parts={structure.parts}
          label={`Cơ cấu phân bổ tổng thu trước giảm trừ (${scopeName})`}
          centerTitle="Tổng thu trước giảm trừ"
          centerTotal={structure.grossTotal}
          centerHint={netRatioHint}
          note={
            effectiveScope === "period" && selectedIndex === null
              ? "Bạn chưa chọn cột nào: vào Xu hướng, bấm một cột rồi quay lại đây. Tạm thời đang hiển thị cả giai đoạn."
              : `Cơ cấu 100% tổng thu của ${scopeName} = Thực nhận + Phí sàn + Voucher shop + Voucher sản phẩm`
          }
        />
      </div>

      <div className="chart-view" hidden={view !== "bubbles"}>
        <RegroupingBudgetBubbles
          periods={data}
          series={bubbleSeries}
          label="Các khoản thu và khấu trừ theo kỳ"
          mode={bubbleMode}
          onModeChange={syncBubbleMode}
          onSelectPeriodIndex={(index) => {
            setPicked({ period, index });
            setScope("period");
          }}
        />
      </div>
    </section>
  );
}

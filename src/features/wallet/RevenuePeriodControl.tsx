// Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047
"use client";

import { useMemo, useState } from "react";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { RegroupingBudgetBubbles } from "@/components/ui/RegroupingBudgetBubbles";
import { ResplittingDonutChart } from "@/components/ui/ResplittingDonutChart";
import type { RevenueAmounts, RevenueRow } from "./services/seller-revenue.service";
import "./revenue-period-control.css";

export type RevenuePeriod = "7" | "30" | "90" | "all";

const periods = [
  { value: "7", label: "7 ngày" },
  { value: "30", label: "30 ngày" },
  { value: "90", label: "90 ngày" },
  { value: "all", label: "Toàn bộ" },
] as const;

export const revenueSeries = [
  { key: "gross", label: "Tổng thu trước giảm trừ", direction: "credit", color: "var(--info)" },
  { key: "productDiscount", label: "Voucher sản phẩm", direction: "debit", color: "var(--primary)" },
  { key: "shopDiscount", label: "Voucher shop", direction: "debit", color: "var(--warning)" },
  { key: "fee", label: "Phí sàn", direction: "debit", color: "var(--ink)" },
  { key: "net", label: "Thực nhận", direction: "credit", color: "var(--success)" },
] as const satisfies ReadonlyArray<{
  key: keyof RevenueAmounts;
  label: string;
  direction: "credit" | "debit";
  color: string;
}>;

const day = 86_400_000;
const binCount = 14;
const chartDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });

function periodData(rows: RevenueRow[], period: RevenuePeriod, now: number) {
  const duration = period === "all" ? 0 : Number(period) * day;
  const dates = rows.map(row => Date.parse(row.completedAt)).filter(time => Number.isFinite(time) && time <= now);
  const start = duration ? now - duration : Math.min(now, ...dates);
  const span = Math.max(1, now - start);
  const bins = Array.from({ length: binCount }, (): RevenueAmounts => ({
    gross: 0, productDiscount: 0, shopDiscount: 0, fee: 0, net: 0,
  }));

  for (const row of rows) {
    const time = Date.parse(row.completedAt);
    if (!Number.isFinite(time) || time < start || time > now) continue;
    const bin = bins[Math.min(binCount - 1, Math.floor((time - start) / span * binCount))];
    for (const { key, direction } of revenueSeries) {
      const amount = direction === "debit" ? -row[key] : row[key];
      bin[key] += amount;
    }
  }
  return bins.map((amounts, index) => ({
    label: chartDate.format(start + (index + .5) * span / binCount),
    amounts,
  }));
}

export function RevenuePeriodControl({ period, onChange, rows, now }: {
  period: RevenuePeriod;
  onChange: (period: RevenuePeriod) => void;
  rows: RevenueRow[];
  now: number;
}) {
  const [showDonut, setShowDonut] = useState(false);
  const data = useMemo(() => periodData(rows, period, now), [rows, period, now]);

  return <section className="seller-revenue-chart" aria-label="Biểu đồ doanh thu theo kỳ">
    <header className="seller-revenue-chart-header">
      <h3>Doanh thu theo kỳ</h3>
      <FluidChoiceBar options={periods} value={period} onChange={onChange} ariaLabel="Kỳ báo cáo" compact />
      <button type="button" className="button button-secondary button-small" onClick={() => setShowDonut(!showDonut)}>
        {showDonut ? "Xem biểu đồ bong bóng" : "Xem biểu đồ bánh"}
      </button>
    </header>
    <div hidden={showDonut}><RegroupingBudgetBubbles periods={data} series={revenueSeries} label="Các khoản doanh thu theo kỳ" /></div>
    <div hidden={!showDonut}><ResplittingDonutChart periods={data} series={revenueSeries} label="Các khoản doanh thu theo kỳ" /></div>
  </section>;
}

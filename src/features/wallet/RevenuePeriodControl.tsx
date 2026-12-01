// Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047
"use client";

import { useMemo, useState } from "react";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { formatMoney } from "@/lib/presentation";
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
  { key: "gross", label: "Tổng thu trước giảm trừ", direction: "credit", color: "#3b82f6" },
  { key: "productDiscount", label: "Voucher sản phẩm", direction: "debit", color: "#e45271" },
  { key: "shopDiscount", label: "Voucher shop", direction: "debit", color: "#a46bea" },
  { key: "fee", label: "Phí sàn", direction: "debit", color: "#d98a20" },
  { key: "net", label: "Thực nhận", direction: "credit", color: "#219674" },
] as const satisfies ReadonlyArray<{
  key: keyof RevenueAmounts;
  label: string;
  direction: "credit" | "debit";
  color: string;
}>;

const day = 86_400_000;
const binCount = 14;
const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const chartDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

function periodData(rows: RevenueRow[], period: RevenuePeriod, now: number) {
  const duration = period === "all" ? 0 : Number(period) * day;
  const dates = rows.map(row => Date.parse(row.completedAt)).filter(time => Number.isFinite(time) && time <= now);
  const start = duration ? now - duration : Math.min(now, ...dates);
  const span = Math.max(1, now - start);
  const bins = Array.from({ length: binCount }, (): RevenueAmounts => ({
    gross: 0, productDiscount: 0, shopDiscount: 0, fee: 0, net: 0,
  }));
  const totals: RevenueAmounts = { gross: 0, productDiscount: 0, shopDiscount: 0, fee: 0, net: 0 };

  for (const row of rows) {
    const time = Date.parse(row.completedAt);
    if (!Number.isFinite(time) || time < start || time > now) continue;
    const bin = bins[Math.min(binCount - 1, Math.floor((time - start) / span * binCount))];
    for (const { key, direction } of revenueSeries) {
      const amount = direction === "debit" ? -row[key] : row[key];
      bin[key] += amount;
      totals[key] += amount;
    }
  }
  return { start, bins, totals };
}

function linePath(coords: { x: number; y: number }[]) {
  return coords.map(({ x, y }, index) => {
    if (index === 0) return `M ${x} ${y}`;
    const previous = coords[index - 1];
    const midX = (previous.x + x) / 2;
    return `C ${midX} ${previous.y} ${midX} ${y} ${x} ${y}`;
  }).join(" ");
}

export function RevenuePeriodControl({ period, onChange, rows, now }: {
  period: RevenuePeriod;
  onChange: (period: RevenuePeriod) => void;
  rows: RevenueRow[];
  now: number;
}) {
  const [focused, setFocused] = useState<keyof RevenueAmounts | null>(null);
  const { start, bins, totals } = useMemo(() => periodData(rows, period, now), [rows, period, now]);
  const values = bins.flatMap(bin => revenueSeries.map(({ key }) => bin[key]));
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const x = (index: number) => 66 + index * 542 / (binCount - 1);
  const y = (amount: number) => max === min ? 109 : 198 - (amount - min) * 178 / (max - min);

  return <section className="seller-revenue-chart" aria-label="Biểu đồ doanh thu theo kỳ">
    <header className="seller-revenue-chart-header">
      <h3>Doanh thu theo kỳ</h3>
      <FluidChoiceBar options={periods} value={period} onChange={onChange} ariaLabel="Kỳ báo cáo" compact />
    </header>
    <svg className="seller-revenue-plot" viewBox="0 0 620 214" role="img"
      aria-label="Biểu đồ đường doanh thu, giảm giá sản phẩm, voucher shop, phí sàn và thực nhận">
      {(max === min ? [0] : [max, (max + min) / 2, min]).map(amount => <g key={amount}>
        <line x1="66" x2="608" y1={y(amount)} y2={y(amount)} />
        <text x="57" y={y(amount)} textAnchor="end" dominantBaseline="middle">{compact.format(amount)}</text>
      </g>)}
      {min < 0 && max > 0 && <line className="seller-revenue-chart-zero" x1="66" x2="608" y1={y(0)} y2={y(0)} />}
      {[...revenueSeries.filter(({ key }) => key !== focused), ...revenueSeries.filter(({ key }) => key === focused)]
        .map(({ key, color }) => <path key={key} stroke={color} opacity={focused && focused !== key ? .16 : 1}
          strokeWidth={focused === key ? 3.5 : 2.25}
          d={linePath(bins.map((bin, index) => ({ x: x(index), y: y(bin[key]) })))} />)}
    </svg>
    <div className="seller-revenue-chart-dates"><span>{chartDate.format(start)}</span><span>{chartDate.format(now)}</span></div>
    <div className="seller-revenue-series">
      {revenueSeries.map(({ key, label, color }) => (
        <button type="button" key={key} aria-pressed={focused === key}
          onClick={() => setFocused(focused === key ? null : key)}
          style={{ borderColor: focused === key ? color : undefined }}>
          <span className="seller-revenue-series-dot" style={{ backgroundColor: color }} aria-hidden="true" />
          <span>{label}</span>
          <strong>{totals[key] < 0 ? "−" : totals[key] > 0 ? "+" : ""}{formatMoney(Math.abs(totals[key]))}</strong>
        </button>
      ))}
    </div>
  </section>;
}

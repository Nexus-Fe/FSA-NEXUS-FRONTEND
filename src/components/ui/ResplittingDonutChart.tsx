// Lucian UX/UI Prompt #097 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#097
"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/presentation";
import "./resplitting-donut-chart.css";

type Series<K extends string> = { key: K; label: string; color: string };
const radius = 80;
const circumference = 2 * Math.PI * radius;
const gap = 3;
const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const percentage = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });

export function ResplittingDonutChart<K extends string>({ periods, series, label }: {
  periods: { amounts: Record<K, number> }[];
  series: readonly Series<K>[];
  label: string;
}) {
  const [hidden, setHidden] = useState<ReadonlySet<K>>(() => new Set());
  const [active, setActive] = useState<K | null>(null);
  const items = series.map(measure => ({
    ...measure,
    amount: periods.reduce((sum, period) => sum + period.amounts[measure.key], 0),
  }));
  const visible = items.filter(item => !hidden.has(item.key) && item.amount !== 0);
  const totalMagnitude = visible.reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const focused = visible.find(item => item.key === active);

  function toggle(key: K) {
    if (!hidden.has(key) && visible.length === 1 && visible[0].key === key) return;
    setHidden(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  let offset = 0;
  const slices = [];
  for (const item of items) {
    const fraction = totalMagnitude && !hidden.has(item.key) ? Math.abs(item.amount) / totalMagnitude : 0;
    const length = fraction * circumference;
    const sliceGap = Math.min(gap, length / 4);
    const midAngle = (offset + length / 2) / radius;
    const dashOffset = -offset - sliceGap / 2;
    offset += length;
    slices.push({ ...item, length: length - sliceGap, dashOffset, midAngle });
  }

  return <section className="u097" aria-label={`${label} · biểu đồ bánh`}>
    <div className="u097-ring">
      <svg viewBox="0 0 216 216" aria-hidden="true" onPointerLeave={() => setActive(null)}>
        <circle className="u097-track" cx="108" cy="108" r={radius} />
        {slices.map(({ key, color, length, dashOffset, midAngle }) => {
          const selected = focused?.key === key;
          return <circle key={key} className="u097-slice" cx="108" cy="108" r={radius}
            stroke={color}
            style={{
              strokeDasharray: `${length} ${circumference}`,
              strokeDashoffset: dashOffset,
              strokeWidth: selected ? 34 : 26,
              opacity: length === 0 ? 0 : focused && !selected ? .38 : 1,
              pointerEvents: length === 0 ? "none" : undefined,
              transform: selected ? `translate(${Math.cos(midAngle) * 7}px, ${Math.sin(midAngle) * 7}px)` : undefined,
            }}
            onPointerEnter={() => setActive(key)} onClick={() => toggle(key)} />;
        })}
      </svg>
      <div className="u097-center" aria-live="polite">
        <div key={focused?.key ?? "summary"}>
          {focused ? <>
            <small>{focused.label}</small>
            <strong>{formatMoney(focused.amount)}</strong>
            <span>{percentage.format(Math.abs(focused.amount) / totalMagnitude)} tỷ trọng</span>
          </> : <>
            <small>Chỉ số đang hiển thị</small>
            <strong>{visible.length} khoản</strong>
            {visible.length === 0 && <span>Chưa có phát sinh</span>}
          </>}
        </div>
      </div>
    </div>
    <p className="u097-note">Tỷ trọng theo độ lớn của các khoản đang hiện</p>
    <div className="u097-legend" role="group" aria-label="Các khoản trong biểu đồ"
      onPointerLeave={event => {
        if (!event.currentTarget.contains(document.activeElement)) setActive(null);
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}>
      {items.map(({ key, label: name, color, amount }) => {
        const shown = !hidden.has(key);
        const lastVisible = visible.length === 1 && visible[0].key === key;
        return <button type="button" key={key} aria-pressed={shown}
          aria-disabled={amount === 0 || lastVisible}
          aria-label={`${name}, ${formatMoney(amount)}`}
          onFocus={() => setActive(key)} onPointerEnter={() => setActive(key)}
          onClick={() => { if (amount !== 0) toggle(key); }}>
          <span className="u097-chip" style={{ borderColor: color, background: shown ? color : undefined }} aria-hidden="true" />
          <span className="u097-name">{name}</span>
          <strong aria-hidden="true">{compact.format(amount)} ₫</strong>
        </button>;
      })}
    </div>
  </section>;
}

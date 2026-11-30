// Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#047
"use client";

import { useCallback, useEffect, useId, useMemo, useRef } from "react";
import { formatMoney } from "@/lib/presentation";
import type { RevenueRow } from "./services/seller-revenue.service";
import "./revenue-period-control.css";

export type RevenuePeriod = "7" | "30" | "90" | "all";

const periods: { value: RevenuePeriod; label: string; description: string }[] = [
  { value: "7", label: "7 ngày", description: "Doanh thu 7 ngày qua" },
  { value: "30", label: "30 ngày", description: "Doanh thu 30 ngày qua" },
  { value: "90", label: "90 ngày", description: "Doanh thu 90 ngày qua" },
  { value: "all", label: "Toàn bộ", description: "Doanh thu từ trước đến nay" },
];

type AnimatedValues = { value: number; change: number; points: number[] };

function periodData(rows: RevenueRow[], period: RevenuePeriod, now: number) {
  const duration = period === "all" ? 0 : Number(period) * 86400000;
  const timestamps = rows.map(row => new Date(row.completedAt).getTime()).filter(Number.isFinite);
  const start = duration ? now - duration : Math.min(now, ...timestamps);
  const span = Math.max(1, now - start);
  const bins = Array<number>(14).fill(0);
  let value = 0;
  let previous = 0;
  for (const row of rows) {
    const time = new Date(row.completedAt).getTime();
    if (!Number.isFinite(time) || time > now) continue;
    if (time >= start) {
      value += row.net;
      const index = Math.min(13, Math.floor((time - start) / span * 14));
      bins[index] += row.net;
    } else if (duration && time >= start - duration) {
      previous += row.net;
    }
  }
  const peak = Math.max(1, ...bins);
  return {
    value,
    change: duration && previous > 0 ? (value - previous) / previous * 100 : null,
    points: bins.map(amount => 0.05 + amount / peak * 0.85),
  };
}

function linePath(points: number[], width: number) {
  const coords = points.map((point, index) => [index * width / (points.length - 1), 140 - Math.max(0.05, Math.min(0.98, point)) * 120]);
  let path = `M${coords[0][0]},${coords[0][1]}`;
  for (let index = 0; index < coords.length - 1; index++) {
    const before = coords[index - 1] ?? coords[index];
    const current = coords[index];
    const next = coords[index + 1];
    const after = coords[index + 2] ?? next;
    path += `C${(current[0] + (next[0] - before[0]) / 6).toFixed(1)},${(current[1] + (next[1] - before[1]) / 6).toFixed(1)} ${
      (next[0] - (after[0] - current[0]) / 6).toFixed(1)},${(next[1] - (after[1] - current[1]) / 6).toFixed(1)} ${next[0].toFixed(1)},${next[1].toFixed(1)}`;
  }
  return { path, last: coords[coords.length - 1] };
}

export function RevenuePeriodControl({ period, onChange, rows, now }: {
  period: RevenuePeriod;
  onChange: (period: RevenuePeriod) => void;
  rows: RevenueRow[];
  now: number;
}) {
  const gradientId = useId().replace(/:/g, "");
  const activeIndex = periods.findIndex(option => option.value === period);
  const target = useMemo(() => periodData(rows, period, now), [rows, period, now]);
  const segmentRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const numberRef = useRef<HTMLSpanElement>(null);
  const percentRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const chartWidthRef = useRef(350);
  const shownRef = useRef<AnimatedValues>({ value: 0, change: 0, points: Array(14).fill(0.15) });
  const previousIndexRef = useRef(activeIndex);

  const paint = useCallback((state: AnimatedValues) => {
    const width = chartWidthRef.current;
    const { path, last } = linePath(state.points, width);
    if (lineRef.current) lineRef.current.setAttribute("d", path);
    if (areaRef.current) areaRef.current.setAttribute("d", `${path}L${width},150L0,150Z`);
    for (const circle of [dotRef.current, haloRef.current]) {
      circle?.setAttribute("cx", String(last[0]));
      circle?.setAttribute("cy", String(last[1]));
    }
    if (numberRef.current) {
      const value = Math.round(state.value);
      numberRef.current.textContent = `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatMoney(Math.abs(value))}`;
      numberRef.current.dataset.flow = value > 0 ? "credit" : value < 0 ? "debit" : "neutral";
    }
    if (percentRef.current) percentRef.current.textContent = `${Math.abs(state.change).toFixed(1)}%`;
  }, []);

  useEffect(() => {
    const segment = segmentRef.current;
    const knob = knobRef.current;
    if (!segment || !knob) return;
    const direction = activeIndex - previousIndexRef.current;
    segment.classList.toggle("go-r", direction > 0);
    segment.classList.toggle("go-l", direction < 0);
    previousIndexRef.current = activeIndex;
    const place = () => {
      const option = optionRefs.current[activeIndex];
      if (!option) return;
      knob.style.setProperty("--l", `${option.offsetLeft}px`);
      knob.style.setProperty("--r", `${segment.clientWidth - option.offsetLeft - option.offsetWidth}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(segment);
    return () => observer.disconnect();
  }, [activeIndex]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const resize = () => {
      const width = Math.max(1, chart.clientWidth);
      chartWidthRef.current = width;
      svgRef.current?.setAttribute("viewBox", `0 0 ${width} 150`);
      svgRef.current?.querySelectorAll(".u047-grid line").forEach(line => line.setAttribute("x2", String(width)));
      paint(shownRef.current);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(chart);
    return () => observer.disconnect();
  }, [paint]);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const to: AnimatedValues = { value: target.value, change: target.change ?? 0, points: target.points };
    if (reduceMotion) {
      shownRef.current = to;
      paint(to);
      return;
    }
    const from = { ...shownRef.current, points: [...shownRef.current.points] };
    let frame = 0;
    let start = 0;
    const step = (time: number) => {
      if (!start) start = time;
      const progress = Math.min(1, (time - start) / 750);
      const eased = 1 - Math.pow(1 - progress, 4);
      shownRef.current = {
        value: from.value + (to.value - from.value) * eased,
        change: from.change + (to.change - from.change) * eased,
        points: from.points.map((point, index) => point + (to.points[index] - point) * eased),
      };
      paint(shownRef.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, paint]);

  return <div className="u047" aria-label="Doanh thu theo kỳ">
    <div className="u047-seg" ref={segmentRef} role="radiogroup" aria-label="Kỳ báo cáo">
      <span className="u047-knob" ref={knobRef} aria-hidden="true" />
      {periods.map((option, index) => <button key={option.value} ref={node => { optionRefs.current[index] = node; }} className="u047-opt" type="button" role="radio" aria-checked={period === option.value} tabIndex={period === option.value ? 0 : -1} onClick={() => onChange(option.value)} onKeyDown={event => {
        const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
        if (!direction) return;
        event.preventDefault();
        const nextIndex = (index + direction + periods.length) % periods.length;
        onChange(periods[nextIndex].value);
        optionRefs.current[nextIndex]?.focus();
      }}>{option.label}</button>)}
    </div>
    <div className="u047-lab">{periods[activeIndex].description}</div>
    <div className="u047-row" aria-live="polite"><span className="u047-num" ref={numberRef}>{formatMoney(0)}</span>{target.change !== null && <span className={`u047-chg${target.change < 0 ? " down" : ""}`} aria-label={`${target.change < 0 ? "Giảm" : "Tăng"} ${Math.abs(target.change).toFixed(1)}% so với kỳ trước`}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5L6 4l3.5 3.5" /></svg><span ref={percentRef}>0.0%</span></span>}</div>
    <div className="u047-chart" ref={chartRef} role="img" aria-label={`Đường doanh thu thực nhận ${periods[activeIndex].description.toLowerCase()}`}>
      <svg ref={svgRef} viewBox="0 0 350 150" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ux-accent)" stopOpacity=".28" /><stop offset="1" stopColor="var(--ux-accent)" stopOpacity="0" /></linearGradient></defs>
        <g className="u047-grid"><line x1="0" x2="350" y1="40" y2="40" /><line x1="0" x2="350" y1="85" y2="85" /></g>
        <path className="u047-area" ref={areaRef} fill={`url(#${gradientId})`} />
        <path className="u047-line" ref={lineRef} />
        <circle className="u047-halo" ref={haloRef} r="9" />
        <circle className="u047-dot" ref={dotRef} r="5.5" />
      </svg>
    </div>
  </div>;
}

// Lucian UX/UI Prompt #204 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#204
"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/presentation";
import "./regrouping-budget-bubbles.css";

type Measure<K extends string> = { key: K; label: string; color: string };
type Period<K extends string> = { label: string; amounts: Record<K, number> };
type Mode = "all" | "measure" | "period";
const modes: { value: Mode; label: string }[] = [
  { value: "all", label: "Tất cả" }, { value: "measure", label: "Theo khoản" }, { value: "period", label: "Theo kỳ" },
];

const width = 540;
const height = 330;
const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

function groupedPeriods<K extends string>(periods: Period<K>[], series: readonly Measure<K>[]) {
  const count = Math.min(7, periods.length);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor(index * periods.length / count);
    const end = Math.floor((index + 1) * periods.length / count);
    const first = periods[start].label;
    const last = periods[end - 1].label;
    return {
      label: first === last ? first : `${first} – ${last}`,
      amounts: Object.fromEntries(series.map(({ key }) => [
        key, periods.slice(start, end).reduce((sum, period) => sum + period.amounts[key], 0),
      ])) as Record<K, number>,
    };
  });
}

type Bubble = {
  id: string; name: string; color: string; amount: number; measure: string; period: string; radius: number;
};
type Position = { x: number; y: number; radius: number };
type Group = { id: string; label: string; summary: string; bubbles: Bubble[] };

function pack(items: Bubble[], centerX: number, centerY: number, cellWidth: number, cellHeight: number) {
  const scale = Math.min(1, Math.min(cellWidth, cellHeight) /
    (3.3 * Math.sqrt(items.reduce((sum, item) => sum + (item.radius + 1.5) ** 2, 0))));
  const points = items.map((bubble, index) => {
    const angle = index * 2.399963;
    const distance = 7 * Math.sqrt(index);
    return {
      ...bubble, radius: bubble.radius * scale,
      x: centerX + distance * Math.cos(angle), y: centerY + distance * Math.sin(angle),
    };
  });

  for (let step = 0; step < 100; step++) {
    for (const point of points) {
      point.x += (centerX - point.x) * .085;
      point.y += (centerY - point.y) * .085;
    }
    for (let index = 0; index < points.length; index++) {
      const first = points[index];
      for (let other = index + 1; other < points.length; other++) {
        const second = points[other];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.hypot(dx, dy) || .01;
        const overlap = (first.radius + second.radius + 1.5 - distance) / 2;
        if (overlap <= 0) continue;
        const moveX = dx / distance * overlap;
        const moveY = dy / distance * overlap;
        first.x -= moveX;
        first.y -= moveY;
        second.x += moveX;
        second.y += moveY;
      }
    }
  }
  return points;
}

function layout(groups: Group[]) {
  const columns = groups.length < 4 ? Math.max(1, groups.length) : 3;
  const rows = Math.ceil(groups.length / columns);
  const cellWidth = (width - 24) / columns;
  const cellHeight = (height - 12) / Math.max(1, rows);
  const positions = new Map<string, Position>();
  const labels = groups.map((group, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, groups.length - row * columns);
    const x = width / 2 + (index % columns - (inRow - 1) / 2) * cellWidth;
    const y = 6 + row * cellHeight + cellHeight * .56;
    const packed = pack(group.bubbles, x, y, cellWidth - 12, cellHeight - 26);
    for (const point of packed) positions.set(point.id, point);
    return { ...group, x, y: Math.min(...packed.map(point => point.y - point.radius)) - 12, cellWidth };
  });
  return { positions, labels };
}

export function RegroupingBudgetBubbles<K extends string>({ periods, series, label }: {
  periods: Period<K>[];
  series: readonly Measure<K>[];
  label: string;
}) {
  const [mode, setMode] = useState<Mode>("all");
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const bubbles = useMemo(() => {
    const data = groupedPeriods(periods, series);
    const peak = Math.max(1, ...data.flatMap(period => series.map(({ key }) => Math.abs(period.amounts[key]))));
    return data.flatMap((period, index) => series.flatMap(({ key, label: name, color }) => {
      const amount = period.amounts[key];
      return Number.isFinite(amount) && amount !== 0 ? [{
        id: `${index}:${key}`, measure: key, period: period.label, periodIndex: index, name, amount,
        color, radius: 6 + 23 * Math.sqrt(Math.abs(amount) / peak),
      }] : [];
    }));
  }, [periods, series]);

  const { positions, labels } = useMemo(() => {
    if (bubbles.length === 0) return layout([]);
    const groups = new Map<string, Group>();
    const measure = new Map<string, string>(series.map(({ key, label: name }) => [key, name]));
    for (const bubble of bubbles) {
      const id = mode === "all" ? "all" : mode === "measure" ? bubble.measure : String(bubble.periodIndex);
      const name = mode === "all" ? "Tất cả" : mode === "measure" ? measure.get(id)! : bubble.period;
      const group = groups.get(id);
      if (group) group.bubbles.push(bubble);
      else groups.set(id, { id, label: name, summary: "", bubbles: [bubble] });
    }
    return layout([...groups.values()].map(group => ({
      ...group,
      summary: mode === "measure"
        ? compact.format(group.bubbles.reduce((sum, bubble) => sum + bubble.amount, 0)) + " ₫"
        : group.bubbles.length + " khoản",
    })));
  }, [bubbles, mode, series]);

  const selected = bubbles.find(bubble => bubble.id === (hovered ?? pinned));
  const tooltipPoint = selected ? positions.get(selected.id) : undefined;
  function toggle(id: string) {
    setPinned(pinned === id ? null : id);
  }

  return <section className="u204" aria-label={label}>
    <div className="u204-tabs" role="group" aria-label="Gom nhóm biểu đồ">
      <span className="u204-pill" aria-hidden="true" style={{ transform: `translateX(${modes.findIndex(item => item.value === mode) * 100}%)` }} />
      {modes.map(item => <button type="button" key={item.value} aria-pressed={mode === item.value} onClick={() => {
        setMode(item.value);
        setHovered(null);
        setPinned(null);
      }}>{item.label}</button>)}
    </div>
    {bubbles.length > 0 ? <div className="u204-stage" onPointerLeave={() => setHovered(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-label={label}>
        {bubbles.map(bubble => {
          const point = positions.get(bubble.id);
          if (!point) return null;
          return <g key={bubble.id} role="button" tabIndex={0}
            aria-pressed={pinned === bubble.id}
            aria-label={`${bubble.name}, ${bubble.period}, ${formatMoney(bubble.amount)}`}
            className="u204-bubble" style={{ transform: `translate(${point.x}px, ${point.y}px)`,
              opacity: (selected && selected.id !== bubble.id) || (highlight && highlight !== bubble.measure) ? .45 : 1 }}
            onFocus={() => setHovered(bubble.id)} onBlur={() => setHovered(null)}
            onPointerEnter={() => setHovered(bubble.id)} onPointerLeave={() => setHovered(null)}
            onClick={() => toggle(bubble.id)} onKeyDown={event => {
              if (event.key === "Escape") { setHovered(null); setPinned(null); }
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              toggle(bubble.id);
            }}>
            <circle className="u204-disc" r={point.radius} fill={bubble.color} />
            <circle className="u204-glint" cx={-point.radius * .3} cy={-point.radius * .35} r={point.radius * .35} />
          </g>;
        })}
      </svg>
      {labels.map(group => <div key={group.id} className="u204-label" title={`${group.label} · ${group.summary}`}
        style={{ left: `${group.x / width * 100}%`, top: `${Math.max(8, group.y) / height * 100}%`, maxWidth: `${group.cellWidth / width * 100}%` }}>
        <span>{group.label}</span><strong>{group.summary}</strong>
      </div>)}
      {selected && tooltipPoint && <div className="u204-tip" role="status" style={{
        left: `${Math.max(25, Math.min(75, tooltipPoint.x / width * 100))}%`,
        top: `${Math.max(12, (tooltipPoint.y - tooltipPoint.radius - 7) / height * 100)}%`,
      }}>
        <strong>{selected.name}</strong><span>{selected.period} · {formatMoney(selected.amount)}</span>
      </div>}
    </div> : <p className="u204-empty">Chưa có phát sinh trong kỳ.</p>}
    <div className="u204-legend" role="group" aria-label="Các khoản trong biểu đồ">
      {series.map(({ key, label: name, color }) => <button type="button" key={key} aria-pressed={highlight === key}
        onClick={() => {
          setPinned(null);
          setHighlight(highlight === key ? null : key);
        }}>
        <span aria-hidden="true" style={{ background: color }} />{name}
      </button>)}
    </div>
  </section>;
}

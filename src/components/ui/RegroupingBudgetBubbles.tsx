// Lucian UX/UI Prompt #204 · Adapted to Nexus Editorial Monochrome System
"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/presentation";
import { formatCompactVnd } from "./chart-math";
import "./regrouping-budget-bubbles.css";

type Measure<K extends string> = { key: K; label: string; color: string };
type Period<K extends string> = { label: string; amounts: Record<K, number> };
export type BubbleMode = "all" | "measure" | "period";
const modes: { value: BubbleMode; label: string; hint: string }[] = [
  { value: "all", label: "Gộp chung", hint: "Tất cả bong bóng nằm chung một cụm" },
  { value: "measure", label: "Tách theo khoản", hint: "Mỗi cụm là một khoản tiền (phí sàn, voucher…), gồm nhiều kỳ" },
  { value: "period", label: "Tách theo kỳ", hint: "Mỗi cụm là một khoảng thời gian, gồm các khoản trong kỳ đó" },
];

const WIDTH = 560;
const HEIGHT = 352;

function groupedPeriods<K extends string>(periods: readonly Period<K>[], series: readonly Measure<K>[]) {
  const count = Math.min(6, periods.length);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor((index * periods.length) / count);
    const end = Math.floor(((index + 1) * periods.length) / count);
    const first = periods[start].label;
    const last = periods[end - 1].label;
    return {
      label: first === last ? first : `${first} – ${last}`,
      amounts: Object.fromEntries(
        series.map(({ key }) => [
          key,
          periods.slice(start, end).reduce((sum, period) => sum + (period.amounts[key] ?? 0), 0),
        ]),
      ) as Record<K, number>,
    };
  });
}

type Bubble = {
  id: string;
  name: string;
  color: string;
  amount: number;
  measure: string;
  period: string;
  periodIndex: number;
  radius: number;
};
type Position = { x: number; y: number; radius: number };
type Group = { id: string; label: string; summary: string; bubbles: Bubble[] };

function pack(items: Bubble[], centerX: number, centerY: number, cellWidth: number, cellHeight: number) {
  const scale = Math.min(
    1,
    Math.min(cellWidth, cellHeight) /
      (3.3 * Math.sqrt(items.reduce((sum, item) => sum + (item.radius + 1.8) ** 2, 0))),
  );
  const points = items.map((bubble, index) => {
    const angle = index * 2.399963;
    const distance = 7 * Math.sqrt(index);
    return {
      ...bubble,
      radius: Math.max(3.5, bubble.radius * scale),
      x: centerX + distance * Math.cos(angle),
      y: centerY + distance * Math.sin(angle),
    };
  });

  for (let step = 0; step < 100; step++) {
    for (const point of points) {
      point.x += (centerX - point.x) * 0.085;
      point.y += (centerY - point.y) * 0.085;
    }
    for (let index = 0; index < points.length; index++) {
      const first = points[index];
      for (let other = index + 1; other < points.length; other++) {
        const second = points[other];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.hypot(dx, dy) || 0.01;
        const overlap = (first.radius + second.radius + 1.8 - distance) / 2;
        if (overlap <= 0) continue;
        const moveX = (dx / distance) * overlap;
        const moveY = (dy / distance) * overlap;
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
  const rows = Math.max(1, Math.ceil(groups.length / columns));
  const topSafe = 24;
  const cellWidth = (WIDTH - 24) / columns;
  const cellHeight = (HEIGHT - topSafe - 8) / rows;
  const positions = new Map<string, Position>();
  const labels = groups.map((group, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, groups.length - row * columns);
    const x = WIDTH / 2 + ((index % columns) - (inRow - 1) / 2) * cellWidth;
    const rowTop = topSafe + row * cellHeight;
    const y = rowTop + cellHeight * 0.58;
    const packed = pack(group.bubbles, x, y, cellWidth - 14, cellHeight - 34);
    for (const point of packed) positions.set(point.id, point);
    const minBubbleTop = Math.min(...packed.map((point) => point.y - point.radius));
    const labelY = Math.max(rowTop + 18, minBubbleTop - 6);
    return { ...group, x, y: labelY, cellWidth };
  });
  return { positions, labels };
}

function formatSigned(value: number): string {
  if (!Number.isFinite(value) || value === 0) return formatMoney(0);
  return `${value < 0 ? "−" : "+"}${formatMoney(Math.abs(value))}`;
}

export function RegroupingBudgetBubbles<K extends string>({
  periods,
  series,
  label,
  mode: controlledMode,
  onModeChange,
  onSelectPeriodIndex,
}: {
  periods: readonly Period<K>[];
  series: readonly Measure<K>[];
  label: string;
  mode?: BubbleMode;
  onModeChange?: (mode: BubbleMode) => void;
  onSelectPeriodIndex?: (index: number) => void;
}) {
  const [innerMode, setInnerMode] = useState<BubbleMode>("period");
  const mode = controlledMode ?? innerMode;
  const setMode = (next: BubbleMode) => {
    setInnerMode(next);
    onModeChange?.(next);
  };
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  const bubbles = useMemo(() => {
    if (periods.length === 0) return [];
    const data = groupedPeriods(periods, series);
    const peak = Math.max(
      1,
      ...data.flatMap((period) => series.map(({ key }) => Math.abs(period.amounts[key] ?? 0))),
    );
    return data.flatMap((period, index) =>
      series.flatMap(({ key, label: name, color }) => {
        const amount = period.amounts[key] ?? 0;
        return Number.isFinite(amount) && amount !== 0
          ? [
              {
                id: `${index}:${key}`,
                measure: key,
                period: period.label,
                periodIndex: index,
                name,
                amount,
                color,
                radius: 3.5 + 25 * Math.sqrt(Math.abs(amount) / peak),
              },
            ]
          : [];
      }),
    );
  }, [periods, series]);

  const { positions, labels } = useMemo(() => {
    if (bubbles.length === 0) return layout([]);
    const groups = new Map<string, Group>();
    const measureNames = new Map<string, string>(series.map(({ key, label: name }) => [key, name]));
    for (const bubble of bubbles) {
      const id =
        mode === "all" ? "all" : mode === "measure" ? bubble.measure : String(bubble.periodIndex);
      const name =
        mode === "all"
          ? "Toàn bộ các kỳ"
          : mode === "measure"
            ? measureNames.get(id) ?? id
            : bubble.period;
      const group = groups.get(id);
      if (group) group.bubbles.push(bubble);
      else groups.set(id, { id, label: name, summary: "", bubbles: [bubble] });
    }
    return layout(
      [...groups.values()].map((group) => {
        const signedSum = group.bubbles.reduce((sum, b) => sum + b.amount, 0);
        const posSum = group.bubbles.filter((b) => b.amount > 0).reduce((s, b) => s + b.amount, 0);
        const negSum = group.bubbles.filter((b) => b.amount < 0).reduce((s, b) => s + b.amount, 0);
        let summary: string;
        if (mode === "measure") {
          summary = formatCompactVnd(signedSum);
        } else if (posSum > 0 && negSum < 0) {
          summary = `+${formatCompactVnd(posSum)} / ${formatCompactVnd(negSum)}`;
        } else {
          summary = formatCompactVnd(signedSum);
        }
        return { ...group, summary };
      }),
    );
  }, [bubbles, mode, series]);

  const selected = bubbles.find((bubble) => bubble.id === (hovered ?? pinned));
  const tooltipPoint = selected ? positions.get(selected.id) : undefined;

  function toggle(bubble: Bubble) {
    setPinned(pinned === bubble.id ? null : bubble.id);
    if (mode === "period" && periods.length <= 6 && onSelectPeriodIndex) {
      onSelectPeriodIndex(bubble.periodIndex);
    }
  }

  return (
    <section className="u204" aria-label={`${label} · biểu đồ bong bóng`}>
      <span className="u204-tabs-label">Cách gom bong bóng</span>
      <div className="u204-tabs" role="group" aria-label="Cách gom bong bóng">
        {modes.map((item) => (
          <button
            type="button"
            key={item.value}
            aria-pressed={mode === item.value}
            title={item.hint}
            onClick={() => {
              setMode(item.value);
              setHovered(null);
              setPinned(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {bubbles.length > 0 ? (
        <div className="u204-stage" onPointerLeave={() => setHovered(null)}>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-label={label}>
            {bubbles.map((bubble) => {
              const point = positions.get(bubble.id);
              if (!point) return null;
              const isNegative = bubble.amount < 0;
              return (
                <g
                  key={bubble.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={pinned === bubble.id}
                  aria-label={`${bubble.name}, kỳ ${bubble.period}: ${formatSigned(bubble.amount)}`}
                  className={`u204-bubble${isNegative ? " is-debit" : ""}`}
                  style={{
                    transform: `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`,
                    opacity:
                      (selected && selected.id !== bubble.id) ||
                      (highlight && highlight !== bubble.measure)
                        ? 0.42
                        : 1,
                  }}
                  onFocus={() => setHovered(bubble.id)}
                  onBlur={() => setHovered(null)}
                  onPointerEnter={() => setHovered(bubble.id)}
                  onPointerLeave={() => setHovered(null)}
                  onClick={() => toggle(bubble)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setHovered(null);
                      setPinned(null);
                    }
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    toggle(bubble);
                  }}
                >
                  <circle r={Math.max(10, point.radius)} fill="transparent" />
                  <circle
                    className="u204-disc"
                    r={point.radius}
                    fill={bubble.color}
                    fillOpacity={isNegative ? 0.78 : 1}
                  />
                  {isNegative && point.radius >= 6 && (
                    <circle
                      className="u204-debit-ring"
                      r={Math.max(2, point.radius - 2)}
                      fill="none"
                    />
                  )}
                  <circle
                    className="u204-glint"
                    cx={-point.radius * 0.28}
                    cy={-point.radius * 0.32}
                    r={point.radius * 0.3}
                  />
                </g>
              );
            })}
          </svg>
          {labels.map((group) => (
            <div
              key={group.id}
              className="u204-label"
              title={`${group.label} · ${group.summary}`}
              style={{
                left: `${((group.x / WIDTH) * 100).toFixed(2)}%`,
                top: `${((group.y / HEIGHT) * 100).toFixed(2)}%`,
                maxWidth: `${(((group.cellWidth - 8) / WIDTH) * 100).toFixed(2)}%`,
              }}
            >
              <span>{group.label}</span>
              <strong>{group.summary}</strong>
            </div>
          ))}
          {selected && tooltipPoint && (
            <div
              className="u204-tip"
              role="status"
              style={{
                left: `${Math.max(22, Math.min(78, (tooltipPoint.x / WIDTH) * 100)).toFixed(2)}%`,
                top: `${Math.max(14, ((tooltipPoint.y - tooltipPoint.radius - 8) / HEIGHT) * 100).toFixed(2)}%`,
              }}
            >
              <strong>{selected.name}</strong>
              <span>
                {selected.period} · {formatSigned(selected.amount)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="u204-empty">Chưa có phát sinh trong kỳ.</p>
      )}

      <p className="u204-caption">
        Diện tích tỷ lệ với giá trị tuyệt đối; vòng viền đứt nét biểu thị khoản khấu trừ / chi ra.
      </p>

      <span className="u204-legend-label">Bấm để làm nổi bật một khoản</span>
      <div className="u204-legend" role="group" aria-label="Làm nổi bật theo khoản">
        {series.map(({ key, label: name, color }) => (
          <button
            type="button"
            key={key}
            aria-pressed={highlight === key}
            onClick={() => {
              setPinned(null);
              setHighlight(highlight === key ? null : key);
            }}
          >
            <span aria-hidden="true" style={{ background: color }} />
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}

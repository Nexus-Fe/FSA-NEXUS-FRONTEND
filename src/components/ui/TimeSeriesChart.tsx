"use client";

import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/presentation";
import { computeNiceScale, formatCompactVnd, type ChartMeasure, type ChartPeriod } from "./chart-math";
import "./time-series-chart.css";

const SVG_WIDTH = 640;
const SVG_HEIGHT = 264;
const PAD_LEFT = 66;
const PAD_RIGHT = 16;
const PAD_TOP = 16;
const PAD_BOTTOM = 34;
const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

export function TimeSeriesChart<K extends string>({
  periods,
  series,
  label,
  selectedIndex = null,
  onSelectIndex,
  readoutScope: controlledScope,
  onReadoutScopeChange,
}: {
  periods: readonly ChartPeriod<K>[];
  series: readonly ChartMeasure<K>[];
  label: string;
  selectedIndex?: number | null;
  onSelectIndex?: (index: number) => void;
  /** Lets a parent keep its own detail table in step with the totals shown here. */
  readoutScope?: "period" | "group" | "all";
  onReadoutScopeChange?: (scope: "period" | "group" | "all") => void;
}) {
  const [hidden, setHidden] = useState<ReadonlySet<K>>(() => new Set());
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [innerScope, setInnerScope] = useState<"period" | "group" | "all">("period");
  const readoutScope = controlledScope ?? innerScope;
  const setReadoutScope = (scope: "period" | "group" | "all") => {
    setInnerScope(scope);
    onReadoutScopeChange?.(scope);
  };
  const columnsRef = useRef<SVGGElement>(null);

  const visibleSeries = useMemo(
    () => series.filter((item) => !hidden.has(item.key)),
    [series, hidden],
  );

  const hasData = useMemo(
    () =>
      periods.length > 0 &&
      periods.some((period) => series.some(({ key }) => (period.amounts[key] ?? 0) !== 0)),
    [periods, series],
  );

  const barSeries = useMemo(
    () => visibleSeries.filter((item) => item.kind !== "line"),
    [visibleSeries],
  );
  const lineSeries = useMemo(
    () => visibleSeries.filter((item) => item.kind === "line"),
    [visibleSeries],
  );

  const { scale, zeroY, stacks, lines } = useMemo(() => {
    const extents: number[] = [0];

    const computedStacks = periods.map((period) => {
      let posCursor = 0;
      let negCursor = 0;
      const segments: { key: K; color: string; from: number; to: number; value: number }[] = [];

      for (const item of barSeries) {
        const raw = period.amounts[item.key] ?? 0;
        if (!Number.isFinite(raw) || raw === 0) continue;
        if (raw > 0) {
          const next = posCursor + raw;
          segments.push({ key: item.key, color: item.color, from: posCursor, to: next, value: raw });
          posCursor = next;
        } else {
          const next = negCursor + raw;
          segments.push({ key: item.key, color: item.color, from: negCursor, to: next, value: raw });
          negCursor = next;
        }
      }

      extents.push(negCursor, posCursor);
      return segments;
    });

    for (const period of periods) {
      for (const item of lineSeries) {
        const val = period.amounts[item.key] ?? 0;
        if (Number.isFinite(val)) extents.push(val);
      }
    }
    const minVal = Math.min(...extents);
    const maxVal = Math.max(...extents);

    const nice = computeNiceScale(minVal, maxVal, 4);
    const span = Math.max(1, nice.max - nice.min);
    const toY = (value: number) => PAD_TOP + ((nice.max - value) / span) * PLOT_HEIGHT;

    const slotWidth = periods.length > 0 ? PLOT_WIDTH / periods.length : PLOT_WIDTH;
    const computedLines = lineSeries.map((item) => {
      const points = periods.map((period, idx) => {
        const value = period.amounts[item.key] ?? 0;
        const x = PAD_LEFT + (idx + 0.5) * slotWidth;
        const y = toY(Number.isFinite(value) ? value : 0);
        return { x, y, value, idx };
      });
      const path = points
        .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
        .join(" ");
      return { ...item, points, path };
    });

    return {
      scale: nice,
      zeroY: toY(0),
      stacks: computedStacks.map((segments, idx) => ({
        idx,
        xCenter: PAD_LEFT + (idx + 0.5) * slotWidth,
        slotLeft: PAD_LEFT + idx * slotWidth,
        slotWidth,
        barWidth: Math.max(6, Math.min(34, slotWidth * 0.58)),
        rects: segments.map((seg) => {
          const y1 = toY(seg.from);
          const y2 = toY(seg.to);
          return {
            ...seg,
            y: Math.min(y1, y2),
            height: Math.max(1.5, Math.abs(y2 - y1)),
          };
        }),
      })),
      lines: computedLines,
    };
  }, [periods, barSeries, lineSeries]);

  const validHovered =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < periods.length
      ? hoveredIndex
      : null;
  const pinnedIdx =
    selectedIndex !== null && selectedIndex >= 0 && selectedIndex < periods.length
      ? selectedIndex
      : Math.max(0, periods.length - 1);
  const activeIdx = validHovered ?? pinnedIdx;

  const groupCount = useMemo(() => new Set(periods.map((p) => p.group).filter(Boolean)).size, [periods]);
  const hasGroups = groupCount > 1;
  const pinnedGroup = periods[pinnedIdx]?.group;
  const effectiveScope = readoutScope === "group" && !hasGroups ? "all" : readoutScope;

  const { summaryAmounts } = useMemo(() => {
    const sumOf = (list: readonly ChartPeriod<K>[]) => {
      const totals = {} as Record<K, number>;
      for (const { key } of series) {
        let total = 0;
        for (const period of list) total += period.amounts[key] ?? 0;
        totals[key] = total;
      }
      return totals;
    };
    if (validHovered !== null && periods[validHovered]) {
      return { summaryAmounts: periods[validHovered].amounts };
    }
    if (effectiveScope === "group" && pinnedGroup) {
      const inGroup = periods.filter((p) => p.group === pinnedGroup);
      return { summaryAmounts: sumOf(inGroup) };
    }
    if (effectiveScope === "all" || !periods[pinnedIdx]) {
      return { summaryAmounts: sumOf(periods) };
    }
    return { summaryAmounts: periods[pinnedIdx].amounts };
  }, [validHovered, effectiveScope, pinnedGroup, pinnedIdx, periods, series]);
  const labelStep = Math.max(1, Math.ceil(periods.length / 8));

  function toggleSeries(key: K) {
    if (!hidden.has(key) && visibleSeries.length === 1 && visibleSeries[0].key === key) return;
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function formatSignedMoney(value: number): string {
    if (!Number.isFinite(value) || value === 0) return formatMoney(0);
    return `${value < 0 ? "−" : "+"}${formatMoney(Math.abs(value))}`;
  }

  return (
    <section className="tsc" aria-label={`${label} · biểu đồ theo kỳ`}>
      {hasData ? (
        <>
          <div className="tsc-readout" aria-live="polite">
            <div className="tsc-readout-period">
              <span className="tsc-readout-ask">Đang xem số liệu của:</span>
              <div className="tsc-readout-scope" role="group" aria-label="Chọn phạm vi số liệu hiển thị">
                {([
                  ["period", periods[pinnedIdx]?.detailLabel ?? periods[pinnedIdx]?.label ?? "Kỳ này"],
                  ...(hasGroups ? [["group", `Cả ${(pinnedGroup ?? "năm").toLowerCase()}`]] : []),
                  ["all", `Toàn bộ ${periods.length} kỳ`],
                ] as const).map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={validHovered === null && effectiveScope === value}
                    onClick={() => setReadoutScope(value as "period" | "group" | "all")}
                  >
                    {text}
                  </button>
                ))}
              </div>
              {validHovered !== null ? (
                <small className="tsc-readout-tip is-hover">
                  Đang trỏ: <strong>{periods[validHovered].detailLabel ?? periods[validHovered].label}</strong> (bấm để chọn cố định)
                </small>
              ) : (
                <small className="tsc-readout-tip">Rê chuột lên cột để xem nhanh hoặc bấm để chọn cố định</small>
              )}
            </div>            <div className="tsc-readout-items">
              {visibleSeries.map(({ key, label: name, color, kind }) => {
                const val = summaryAmounts[key] ?? 0;
                return (
                  <div key={key} className="tsc-readout-item">
                    <span
                      className={kind === "line" ? "tsc-swatch tsc-swatch-line" : "tsc-swatch"}
                      style={{ background: color }}
                      aria-hidden="true"
                    />
                    <span>{name}:</span>
                    <strong className={val < 0 ? "is-neg" : undefined}>{formatSignedMoney(val)}</strong>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="tsc-stage" onPointerLeave={() => setHoveredIndex(null)}>
            <svg viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`} role="group" aria-label={label}>
              {/* Horizontal gridlines & Y-axis labels */}
              {scale.ticks.map((tick) => {
                const y = PAD_TOP + ((scale.max - tick) / Math.max(1, scale.max - scale.min)) * PLOT_HEIGHT;
                const isZero = tick === 0;
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_LEFT}
                      x2={SVG_WIDTH - PAD_RIGHT}
                      y1={y}
                      y2={y}
                      className={isZero ? "tsc-zero-line" : "tsc-grid-line"}
                    />
                    <text x={PAD_LEFT - 8} y={y + 4} textAnchor="end" className="tsc-axis-y">
                      {formatCompactVnd(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Interactive period slots & stacked bars */}
              <g ref={columnsRef}>
                {stacks.map(({ idx, xCenter, slotLeft, slotWidth, barWidth, rects }) => {
                  const period = periods[idx];
                  const isActive = activeIdx === idx;
                  const isSelected = selectedIndex === idx;
                  const showTick =
                    idx === 0 ||
                    idx === periods.length - 1 ||
                    isActive ||
                    idx % labelStep === 0;

                  const ariaSummary = visibleSeries
                    .map(({ key, label: name }) => `${name} ${formatSignedMoney(period.amounts[key] ?? 0)}`)
                    .join(", ");

                  return (
                    <g
                      key={`${idx}-${period.label}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={onSelectIndex ? isSelected : isActive}
                      aria-label={`${period.detailLabel ?? period.label}: ${ariaSummary}`}
                      className={`tsc-col${isActive ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
                      onPointerEnter={() => setHoveredIndex(idx)}
                      onFocus={() => setHoveredIndex(idx)}
                      onBlur={() => setHoveredIndex(null)}
                      onClick={() => {
                        if (readoutScope !== "period") setReadoutScope("period");
                        if (onSelectIndex) onSelectIndex(idx);
                        else setHoveredIndex(idx);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          if (onSelectIndex) onSelectIndex(idx);
                        } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                          event.preventDefault();
                          const next = Math.max(
                            0,
                            Math.min(periods.length - 1, idx + (event.key === "ArrowRight" ? 1 : -1)),
                          );
                          const nodes = columnsRef.current?.querySelectorAll<SVGGElement>(".tsc-col");
                          nodes?.[next]?.focus();
                          if (onSelectIndex) onSelectIndex(next);
                        } else if (event.key === "Escape") {
                          setHoveredIndex(null);
                        }
                      }}
                    >
                      <rect
                        x={slotLeft}
                        y={PAD_TOP}
                        width={slotWidth}
                        height={PLOT_HEIGHT}
                        className="tsc-hit"
                      />
                      {rects.map((rect) => (
                        <rect
                          key={rect.key}
                          x={xCenter - barWidth / 2}
                          y={rect.y}
                          width={barWidth}
                          height={rect.height}
                          rx={1.5}
                          fill={rect.color}
                          className="tsc-bar"
                        />
                      ))}
                      {showTick && (
                        <text
                          x={xCenter}
                          y={SVG_HEIGHT - 10}
                          textAnchor="middle"
                          className={`tsc-axis-x${isActive ? " is-active" : ""}`}
                        >
                          {period.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Emphasize 0 baseline over bar edges */}
              <line
                x1={PAD_LEFT}
                x2={SVG_WIDTH - PAD_RIGHT}
                y1={zeroY}
                y2={zeroY}
                className="tsc-zero-overlay"
                pointerEvents="none"
              />

              {/* Net / Trend lines & markers */}
              {lines.map((line) => (
                <g key={line.key} pointerEvents="none">
                  {line.points.length > 1 && (
                    <>
                      <path d={line.path} fill="none" className="tsc-line-halo" />
                      <path d={line.path} fill="none" stroke={line.color} className="tsc-line" />
                    </>
                  )}
                  {line.points.map((pt) => {
                    const isPointActive = activeIdx === pt.idx;
                    const isNeg = pt.value < 0;
                    return (
                      <circle
                        key={pt.idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={isPointActive ? 5 : 3.5}
                        fill={isNeg ? "#d30005" : line.color}
                        className="tsc-dot"
                      />
                    );
                  })}
                </g>
              ))}
            </svg>
          </div>
        </>
      ) : (
        <p className="tsc-empty">Chưa có phát sinh trong kỳ đã chọn.</p>
      )}

      <div className="tsc-legend" role="group" aria-label="Bật tắt các khoản trên biểu đồ">
        {series.map(({ key, label: name, color, kind }) => {
          const shown = !hidden.has(key);
          const isLastVisible = shown && visibleSeries.length === 1;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={shown}
              disabled={isLastVisible}
              title={isLastVisible ? "Cần giữ ít nhất 1 chỉ số hiển thị" : undefined}
              onClick={() => toggleSeries(key)}
            >
              <span
                className={kind === "line" ? "tsc-swatch tsc-swatch-line" : "tsc-swatch"}
                style={{
                  borderColor: color,
                  background: shown ? color : "transparent",
                }}
                aria-hidden="true"
              />
              <span className="tsc-legend-name">{name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

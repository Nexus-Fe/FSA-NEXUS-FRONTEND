// Lucian UX/UI Prompt #097 · Adapted to Nexus Editorial Monochrome System
"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/presentation";
import { buildDonutSlices, formatCompactVnd, type DonutPart } from "./chart-math";
import "./resplitting-donut-chart.css";

type Series<K extends string> = { key: K; label: string; color: string };
const RADIUS = 80;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const percentage = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });

export function ResplittingDonutChart<K extends string>({
  parts,
  periods,
  series,
  label,
  centerTitle = "Tổng cơ cấu",
  centerTotal,
  centerHint,
  note = "Tỷ trọng tính trên các khoản cấu thành độc lập đang bật (100%)",
}: {
  /** Preferred: mutually exclusive non-negative parts that partition a meaningful whole. */
  parts?: readonly DonutPart<K>[];
  /** Legacy fallback when `parts` is omitted. */
  periods?: readonly { amounts: Record<K, number> }[];
  series?: readonly Series<K>[];
  label: string;
  centerTitle?: string;
  centerTotal?: number;
  centerHint?: string;
  note?: string;
}) {
  const [hidden, setHidden] = useState<ReadonlySet<K>>(() => new Set());
  const [active, setActive] = useState<K | null>(null);

  const resolvedParts: DonutPart<K>[] = useMemo(() => {
    if (parts) return [...parts];
    if (!series || !periods) return [];
    return series.map((measure) => ({
      ...measure,
      amount: Math.max(
        0,
        periods.reduce((sum, period) => sum + (period.amounts[measure.key] ?? 0), 0),
      ),
    }));
  }, [parts, periods, series]);

  const { slices, visible, totalVisible } = useMemo(
    () => buildDonutSlices(resolvedParts, hidden, RADIUS, 3),
    [resolvedParts, hidden],
  );

  const positiveCount = useMemo(
    () => resolvedParts.filter((item) => item.amount > 0).length,
    [resolvedParts],
  );

  const focused = slices.find((slice) => slice.shown && slice.key === active);
  const hasSubsetHidden = hidden.size > 0 && visible.length < positiveCount;
  const idleTotal = !hasSubsetHidden && centerTotal != null ? centerTotal : totalVisible;
  const idleTitle = hasSubsetHidden ? "Tổng khoản đang bật" : centerTitle;
  const idleHint =
    visible.length === 0
      ? "Chưa có phát sinh"
      : hasSubsetHidden
        ? `${visible.length}/${positiveCount} khoản đang hiển thị`
        : centerHint ?? `${visible.length} khoản cấu thành`;

  function toggle(key: K) {
    if (!hidden.has(key) && visible.length === 1 && visible[0].key === key) return;
    setHidden((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="u097" aria-label={`${label} · biểu đồ cơ cấu`}>
      <div className="u097-ring">
        <svg viewBox="0 0 216 216" aria-hidden="true" onPointerLeave={() => setActive(null)}>
          <circle className="u097-track" cx="108" cy="108" r={RADIUS} />
          {slices.map(({ key, color, length, dashOffset, midAngle, shown }) => {
            const selected = focused?.key === key;
            return (
              <circle
                key={key}
                className="u097-slice"
                cx="108"
                cy="108"
                r={RADIUS}
                stroke={color}
                style={{
                  strokeDasharray: `${length} ${CIRCUMFERENCE}`,
                  strokeDashoffset: dashOffset,
                  strokeWidth: selected ? 32 : 26,
                  opacity: !shown || length === 0 ? 0 : focused && !selected ? 0.35 : 1,
                  pointerEvents: !shown || length === 0 ? "none" : undefined,
                  transform: selected
                    ? `translate(${(Math.cos(midAngle) * 6).toFixed(2)}px, ${(Math.sin(midAngle) * 6).toFixed(2)}px)`
                    : undefined,
                }}
                onPointerEnter={() => setActive(key)}
                onClick={() => toggle(key)}
              />
            );
          })}
        </svg>
        <div className="u097-center" aria-live="polite">
          <div key={focused?.key ?? (hasSubsetHidden ? "subset" : "summary")}>
            {focused ? (
              <>
                <small>{focused.label}</small>
                <strong>{formatMoney(focused.amount)}</strong>
                <span>{percentage.format(focused.fraction)} tỷ trọng</span>
              </>
            ) : (
              <>
                <small>{idleTitle}</small>
                <strong>{formatMoney(idleTotal)}</strong>
                <span>{idleHint}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <p className="u097-note">{note}</p>

      <div
        className="u097-legend"
        role="group"
        aria-label="Các khoản cấu thành trong biểu đồ"
        onPointerLeave={(event) => {
          if (!event.currentTarget.contains(document.activeElement)) setActive(null);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
        }}
      >
        {slices.map(({ key, label: name, color, amount, fraction, shown }) => {
          const isZero = amount <= 0;
          const lastVisible = shown && visible.length === 1;
          const shareText = shown && totalVisible > 0 ? percentage.format(fraction) : "0%";
          return (
            <button
              type="button"
              key={key}
              aria-pressed={!hidden.has(key)}
              disabled={isZero || lastVisible}
              title={
                isZero
                  ? "Khoản này bằng 0 trong kỳ"
                  : lastVisible
                    ? "Cần giữ ít nhất 1 khoản hiển thị"
                    : undefined
              }
              aria-label={`${name}: ${formatMoney(amount)} (${shareText})`}
              onFocus={() => {
                if (!isZero && shown) setActive(key);
              }}
              onPointerEnter={() => {
                if (!isZero && shown) setActive(key);
              }}
              onClick={() => {
                if (!isZero) toggle(key);
              }}
            >
              <span
                className="u097-chip"
                style={{ borderColor: color, background: !hidden.has(key) && !isZero ? color : "transparent" }}
                aria-hidden="true"
              />
              <span className="u097-name">{name}</span>
              <span className="u097-meta" aria-hidden="true">
                <em>{shareText}</em>
                <strong>{formatCompactVnd(amount)}</strong>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

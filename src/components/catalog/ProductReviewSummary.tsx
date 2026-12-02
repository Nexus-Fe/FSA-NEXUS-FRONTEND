/* Lucian UX/UI Prompt #261 · Adapted to Nexus Editorial Monochrome System */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { computeStarDistribution, type StarDistributionInput } from "@/components/ui/chart-math";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { formatDateVN } from "@/lib/date-time";
import "./ProductReviewSummary.css";

export type ReviewSummaryItem = {
  id: string;
  rating: number;
  comment: string | null;
  reviewImages?: string[] | null;
  images?: string[] | null;
  createdAt: string;
};

type Props = {
  avgRating: number | null;
  reviewCount: number;
  reviews: ReviewSummaryItem[];
  distribution?: StarDistributionInput | null;
  selectedStar?: number;
  onSelectStar?: (star: number) => void;
  loading?: boolean;
  refreshing?: boolean;
};

export function ProductReviewSummary({
  avgRating,
  reviewCount,
  reviews,
  distribution = null,
  selectedStar: controlledStar,
  onSelectStar,
  loading = false,
  refreshing = false,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [internalStar, setInternalStar] = useState<number>(0);
  const [revealed, setRevealed] = useState(false);

  const isControlled = controlledStar !== undefined && onSelectStar !== undefined;
  const activeStar = isControlled ? controlledStar : internalStar;

  function selectStar(next: number) {
    if (isControlled) onSelectStar(next);
    else setInternalStar(next);
  }

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = window.requestAnimationFrame(() => setRevealed(true));
      return () => window.cancelAnimationFrame(id);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        observer.disconnect();
        window.requestAnimationFrame(() => setRevealed(true));
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { bars } = useMemo(
    () => computeStarDistribution(distribution, reviews),
    [distribution, reviews],
  );

  const avgPercent = avgRating != null ? Math.max(0, Math.min(100, (avgRating / 5) * 100)) : 0;

  // When server-side filtering (`onSelectStar`) is wired, `reviews` already contains matching items for the page.
  const visibleReviews =
    !isControlled && activeStar > 0
      ? reviews.filter((r) => Math.round(r.rating) === activeStar)
      : reviews;

  const selectedBar = activeStar > 0 ? bars.find((b) => b.star === activeStar) : undefined;
  const totalForSelectedStar = selectedBar ? selectedBar.count : visibleReviews.length;

  return (
    <div ref={rootRef} className={`u261${activeStar > 0 ? " is-f" : ""}`}>
      <div className="u261-tp">
        <div className="u261-av">
          <b>{avgRating != null ? avgRating.toFixed(1) : "—"}</b>
          <span className="u261-st" aria-hidden="true">
            ★★★★★<i style={{ width: revealed ? `${avgPercent}%` : "0%" }}>★★★★★</i>
          </span>
          <small>{loading ? "Đang tải điểm đánh giá…" : `${reviewCount} đánh giá`}</small>
        </div>

        <div className="u261-bs" role="group" aria-label="Phân bố và lọc đánh giá theo số sao">
          {bars.map(({ star, count, fillRatio, percent }, index) => {
            const scale = revealed && count > 0 ? fillRatio.toFixed(4) : "0";
            const on = activeStar === star;
            return (
              <button
                key={star}
                type="button"
                className={`u261-br${on ? " is-on" : ""}`}
                aria-pressed={on}
                aria-label={`Lọc đánh giá ${star} sao: ${count} lượt (${percent}%)`}
                onClick={() => selectStar(activeStar === star ? 0 : star)}
              >
                <span>{star}★</span>
                <em>
                  <i
                    style={{
                      transform: `scaleX(${scale})`,
                      transitionDelay: `${0.12 + index * 0.05}s`,
                    }}
                  />
                </em>
                <span className="u261-stat">
                  <strong>{percent}%</strong>
                  <small>({count})</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="u261-hd">
        <span>
          {activeStar > 0
            ? `Đánh giá ${activeStar} sao (${totalForSelectedStar})`
            : `Tất cả đánh giá (${reviewCount || visibleReviews.length})`}
        </span>
        {activeStar > 0 && (
          <button type="button" onClick={() => selectStar(0)}>
            Bỏ lọc sao
          </button>
        )}
      </div>

      {visibleReviews.length === 0 ? (
        <p className="u261-empty">
          {loading
            ? "Đang tải đánh giá…"
            : activeStar > 0
              ? `Chưa có đánh giá ${activeStar} sao nào.`
              : "Chưa có đánh giá nào cho sản phẩm này."}
        </p>
      ) : (
        <div
          className="u261-ls data-state-region"
          data-refreshing={refreshing ? "true" : undefined}
        >
          {visibleReviews.map((r) => {
            const imgs = (r.reviewImages ?? r.images ?? []).filter(Boolean);
            const stars = Math.max(1, Math.min(5, Math.round(r.rating)));
            return (
              <article key={r.id} className="u261-rv">
                <header>
                  <i aria-label={`${stars} trên 5 sao`}>{"★".repeat(stars)}{"☆".repeat(5 - stars)}</i>
                  <span>{formatDateVN(r.createdAt)}</span>
                </header>
                {r.comment && <p>{r.comment}</p>}
                {imgs.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <EvidenceThumbnailGrid urls={imgs} size={56} title="Ảnh đánh giá sản phẩm" />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

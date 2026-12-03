"use client";

import { useRef } from "react";
import { PaginationBar } from "./PaginationBar";

export type AdminPaginationProps = {
  page: number;
  pageSize?: number;
  totalItems?: number;
  totalPages?: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  loading?: boolean;
  itemLabel?: string;
  hideIfSinglePage?: boolean;
  className?: string;
};

function scrollToListTop(navEl: HTMLElement | null) {
  if (!navEl || typeof window === "undefined") return;
  const container =
    navEl.closest<HTMLElement>("#catalog-results, .catalog-results, .shop-directory-page, .product-reviews-panel, .card, .auction-surface") ??
    navEl.parentElement;
  if (!container) return;
  const rect = container.getBoundingClientRect();
  if (rect.top >= 72) return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const targetTop = Math.max(0, window.scrollY + rect.top - 84);
  window.scrollTo({ top: targetTop, behavior: reduced ? "auto" : "smooth" });
}

export function AdminPagination({
  page,
  pageSize = 20,
  totalItems,
  totalPages: propTotalPages,
  onPageChange,
  onPageSizeChange,
  loading = false,
  itemLabel = "bản ghi",
  hideIfSinglePage = true,
  className = "",
}: AdminPaginationProps) {
  const navRef = useRef<HTMLElement>(null);
  const computedTotalPages =
    propTotalPages ??
    (totalItems !== undefined && pageSize > 0 ? Math.ceil(totalItems / pageSize) : 1);
  const totalPages = Math.max(1, computedTotalPages);

  if (hideIfSinglePage && totalPages <= 1 && !onPageSizeChange) {
    return null;
  }

  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  const from = totalItems !== undefined && totalItems > 0 ? (page - 1) * pageSize + 1 : 0;
  const to = totalItems !== undefined ? Math.min(page * pageSize, totalItems) : 0;

  function handlePageChange(nextPage: number) {
    if (loading || nextPage === page) return;
    scrollToListTop(navRef.current);
    onPageChange(nextPage);
  }

  return (
    <nav
      ref={navRef}
      className={`admin-pagination-bar${loading ? " is-loading" : ""}${className ? ` ${className}` : ""}`}
      data-loading={loading ? "true" : undefined}
      aria-busy={loading || undefined}
      aria-label="Phân trang dữ liệu"
    >
      <div className="admin-pagination-info">
        {totalItems !== undefined && totalItems > 0 ? (
          <span>Hiển thị <strong>{from}–{to}</strong> trên <strong>{totalItems}</strong> {itemLabel}</span>
        ) : (
          <span>Trang <strong>{page}</strong> / <strong>{totalPages}</strong></span>
        )}
        {loading && (
          <span className="admin-pagination-status" role="status" aria-live="polite">
            <span className="admin-pagination-status-dot" aria-hidden="true" />
            Đang chuyển trang…
          </span>
        )}
      </div>
      <div className="admin-pagination-controls">
        {/* Nút Về trang đầu (khi có nhiều hơn 5 trang và không ở trang 1) */}
        {totalPages > 5 && (
          <button
            type="button"
            className="admin-pagination-btn is-edge"
            disabled={!hasPrevious || loading}
            onClick={() => handlePageChange(1)}
            aria-label="Trang đầu tiên"
            title="Trang đầu"
          >
            <span aria-hidden="true">«</span>
          </button>
        )}

        <PaginationBar page={page} totalPages={totalPages} onPageChange={handlePageChange} loading={loading} />

        {/* Nút Đến trang cuối (khi có nhiều hơn 5 trang và không ở trang cuối) */}
        {totalPages > 5 && (
          <button
            type="button"
            className="admin-pagination-btn is-edge"
            disabled={!hasNext || loading}
            onClick={() => handlePageChange(totalPages)}
            aria-label="Trang cuối cùng"
            title="Trang cuối"
          >
            <span aria-hidden="true">»</span>
          </button>
        )}
        {onPageSizeChange && (
          <label className="admin-pagination-size">
            <span>Số mục / trang</span>
            <select value={pageSize} disabled={loading} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
              {[...new Set([10, 30, 50, pageSize])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        )}
      </div>
    </nav>
  );
}

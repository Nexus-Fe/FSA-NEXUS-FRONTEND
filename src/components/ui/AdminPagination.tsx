"use client";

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

  return (
    <nav
      className={"admin-pagination-bar " + className}
      aria-label="Phân trang dữ liệu"
    >
      <div className="admin-pagination-info">
        {totalItems !== undefined && totalItems > 0 ? (
          <span>Hiển thị <strong>{from}–{to}</strong> trên <strong>{totalItems}</strong> {itemLabel}</span>
        ) : (
          <span>Trang <strong>{page}</strong> / <strong>{totalPages}</strong></span>
        )}
      </div>
      <div className="admin-pagination-controls">
        {/* Nút Về trang đầu (khi có nhiều hơn 5 trang và không ở trang 1) */}
        {totalPages > 5 && (
          <button
            type="button"
            className="admin-pagination-btn is-edge"
            disabled={!hasPrevious || loading}
            onClick={() => onPageChange(1)}
            aria-label="Trang đầu tiên"
            title="Trang đầu"
          >
            <span aria-hidden="true">«</span>
          </button>
        )}

        <PaginationBar page={page} totalPages={totalPages} onPageChange={onPageChange} disabled={loading} />

        {/* Nút Đến trang cuối (khi có nhiều hơn 5 trang và không ở trang cuối) */}
        {totalPages > 5 && (
          <button
            type="button"
            className="admin-pagination-btn is-edge"
            disabled={!hasNext || loading}
            onClick={() => onPageChange(totalPages)}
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

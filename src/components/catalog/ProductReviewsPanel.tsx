"use client";

import { useState } from "react";
import { AdminPagination, SectionHeading } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { ProductReviewSummary } from "./ProductReviewSummary";
import type { StarDistributionInput } from "@/components/ui/chart-math";

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  reviewImages?: string[] | null;
  images?: string[] | null;
  createdAt: string;
};

type ReviewPage = {
  items: Review[];
  pagination: { pageSize?: number; totalCount?: number; totalPages?: number; hasNextPage: boolean };
};

type Rating = {
  avgRating: number | null;
  reviewCount: number;
  distribution?: StarDistributionInput | null;
};

export type ProductReviewSort = "newest" | "highest_rating" | "lowest_rating";

const SORT_OPTIONS: readonly { value: ProductReviewSort; label: string }[] = [
  { value: "newest", label: "Mới nhất" },
  { value: "highest_rating", label: "Sao cao nhất" },
  { value: "lowest_rating", label: "Sao thấp nhất" },
];

/**
 * Shared public product reviews panel displaying the 5★–1★ distribution histogram,
 * server-side star filtering, sorting, and pagination. Used on both Buyer catalog
 * detail and Seller product management pages.
 */
export function ProductReviewsPanel({
  productId,
  title,
  description,
  showSort = true,
}: {
  productId: string;
  title?: string;
  description?: string;
  showSort?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedStar, setSelectedStar] = useState(0);
  const [sortBy, setSortBy] = useState<ProductReviewSort>("newest");

  const rating = useApiResource(
    productId ? `product-rating:${productId}` : null,
    (signal) =>
      api
        .get<ApiResponse<Rating> | Rating>(
          `/api/v1/products/${encodeURIComponent(productId)}/rating-summary`,
          { signal },
        )
        .then(unwrap),
  );

  const reviewsQuery = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    sortBy,
  });
  if (selectedStar > 0) {
    reviewsQuery.set("rating", String(selectedStar));
  }

  const reviews = useApiResource(
    productId ? `product-reviews:${productId}:${page}:${pageSize}:${selectedStar}:${sortBy}` : null,
    (signal) =>
      api
        .get<ApiResponse<ReviewPage> | ReviewPage>(
          `/api/v1/products/${encodeURIComponent(productId)}/reviews?${reviewsQuery}`,
          { signal },
        )
        .then(unwrap),
    { keepPreviousData: true },
  );

  return (
    <div className="u261-panel">
      {(title || showSort) && (
        <div className="u261-panel-head">
          {title ? (
            <div>
              <SectionHeading title={title} />
              {description && <p className="u261-panel-desc">{description}</p>}
            </div>
          ) : (
            <span />
          )}
          {showSort && (
            <label className="u261-sort">
              <span>Sắp xếp</span>
              <select
                className="select-field"
                value={sortBy}
                aria-label="Sắp xếp đánh giá"
                onChange={(event) => {
                  setSortBy(event.target.value as ProductReviewSort);
                  setPage(1);
                }}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <ProductReviewSummary
        avgRating={rating.data?.avgRating ?? null}
        reviewCount={rating.data?.reviewCount ?? 0}
        distribution={rating.data?.distribution ?? null}
        selectedStar={selectedStar}
        onSelectStar={(star) => {
          setSelectedStar(star);
          setPage(1);
        }}
        reviews={reviews.data?.items ?? []}
        loading={rating.loading || reviews.loading}
        refreshing={reviews.refreshing}
      />

      {rating.error && <ErrorState cause={rating.error} onRetry={rating.reload} />}
      {reviews.error && <ErrorState cause={reviews.error} onRetry={reviews.reload} />}

      <AdminPagination
        page={page}
        pageSize={pageSize}
        totalItems={reviews.data?.pagination.totalCount}
        totalPages={
          reviews.data?.pagination.totalPages ??
          (reviews.data?.pagination.hasNextPage ? page + 1 : page)
        }
        loading={reviews.loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPage(1);
          setPageSize(size);
        }}
        itemLabel="đánh giá"
      />
    </div>
  );
}

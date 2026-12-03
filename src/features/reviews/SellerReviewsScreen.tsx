"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { AdminPagination, Badge, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { StarDisplay } from "@/components/ui/StarRatingInput";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ReputationHistoryBlock, ReputationPolicyBlock } from "@/features/account/ReputationDetails";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateVN } from "@/lib/date-time";
import { statusLabel, TRUST_LEVEL } from "@/lib/status-labels";
import { reviewService } from "./services/review.service";
import "../seller/seller-portal.css";

const SOURCE: Record<string, string> = { Order: "Đơn hàng", Auction: "Đơn đấu giá" };
const STAR_FILTER_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "5", label: "5★" },
  { value: "4", label: "4★" },
  { value: "3", label: "3★" },
  { value: "2", label: "2★" },
  { value: "1", label: "1★" },
];

/** Reviews the seller received, newest first, with the seller's score on top. */
export function SellerReviewsScreen() {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rating, setRating] = useState("");
  const reputation = useApiResource(userId ? "seller-reputation" : null, (signal) => reviewService.myReputation(signal));
  const reviews = useApiResource(
    userId ? `received-reviews:${userId}:${page}:${pageSize}:${rating}` : null,
    (signal) => reviewService.received(userId as string, page, pageSize, rating ? Number(rating) : undefined, signal),
    { keepPreviousData: true },
  );

  return (
    <>
      <PageHeading title="Đánh giá & uy tín" description="Đánh giá người mua dành cho gian hàng của bạn, từ các đơn đã hoàn tất." />
      {reputation.data && (
        <Card className="card-pad">
          <p><strong className="seller-money-amount">{reputation.data.sellerScore}</strong> điểm người bán · mức <strong>{statusLabel(TRUST_LEVEL, reputation.data.sellerTrustLevel)}</strong></p>
          <p>{reputation.data.sellerPositiveReviews} đánh giá tích cực · {reputation.data.sellerNegativeReviews} tiêu cực · {reputation.data.sellerPenaltyCount} lần bị phạt</p>
        </Card>
      )}
      {reputation.error && <ErrorState cause={reputation.error} onRetry={reputation.reload} />}
      <ReputationPolicyBlock />
      <ReputationHistoryBlock />

      <div className="seller-reviews-filter" style={{ margin: "14px 0" }}>
        <FluidChoiceBar
          mode="filter"
          ariaLabel="Lọc đánh giá theo số sao"
          options={STAR_FILTER_OPTIONS}
          value={rating}
          onChange={(next) => {
            setRating(next);
            setPage(1);
          }}
        />
      </div>

      {reviews.error && <ErrorState cause={reviews.error} onRetry={reviews.reload} />}

      {reviews.loading && !reviews.data ? (
        <LoadingState label="Đang tải đánh giá…" />
      ) : reviews.data?.items.length ? (
        <Card className="card-pad">
          <div
            className="seller-review-list data-state-region"
            data-refreshing={reviews.refreshing ? "true" : undefined}
          >
            {reviews.data.items.map((review) => (
                <article key={review.reviewId} className="seller-review">
                  <header>
                    <span className="seller-review-author">
                      <StarDisplay rating={review.rating} size={14} />
                      <strong>{review.reviewerDisplayNameMasked ?? "Người mua"}</strong>
                      <Badge tone="slate">{SOURCE[review.referenceType] ?? review.referenceType}</Badge>
                    </span>
                    <span className="seller-review-date">{formatDateVN(review.createdAt)}</span>
                  </header>
                  <p>{review.comment || "Không có nhận xét."}</p>
                  {review.mediaUrls && review.mediaUrls.length > 0 && (
                    <EvidenceThumbnailGrid urls={review.mediaUrls} size={56} title="Ảnh đánh giá từ người mua" />
                  )}
                </article>
            ))}
          </div>
        </Card>
      ) : (
        !reviews.error && <NoData title="Chưa có đánh giá nào." />
      )}

      {reviews.data && (
        <AdminPagination
          page={page}
          pageSize={pageSize}
          totalItems={reviews.data.pagination.totalCount}
          totalPages={reviews.data.pagination.totalPages}
          loading={reviews.loading}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
          itemLabel="đánh giá"
        />
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { shopAuctionHref, successRateText, type SellerAuctionStatistics } from "./seller-stats";

/** `GET /api/v1/sellers/{id}/auction-statistics`, public. A failure hides the block: it is a nicety, never a reason to break the page. */
export function SellerAuctionStats({ sellerId, compact = false, linkToAuctions = false }: {
  sellerId: string;
  /** One short fact for a header row; nothing at all until an auction has finished. */
  compact?: boolean;
  linkToAuctions?: boolean;
}) {
  const stats = useApiResource(sellerId ? `seller-auction-stats:${sellerId}` : null, async (signal) =>
    unwrap(await api.get<ApiResponse<SellerAuctionStatistics> | SellerAuctionStatistics>(`/api/v1/sellers/${encodeURIComponent(sellerId)}/auction-statistics`, { signal })));
  if (!stats.data) {
    if (!linkToAuctions) return null;
    return stats.error ? <p role="status">
      Chưa tải được thống kê. <button type="button" className="button button-secondary button-small" onClick={stats.reload}>Tải lại</button>
    </p> : <p role="status">Đang tải thống kê đấu giá…</p>;
  }
  if (compact) return stats.data.completedAuctions ? <span>{successRateText(stats.data)}</span> : null;
  if (linkToAuctions) {
    const counts = [
      { status: "ALL", label: "Tất cả phiên", count: stats.data.totalAuctions },
      { status: "RUNNING", label: "Đang diễn ra", count: stats.data.runningAuctions },
      { status: "SETTLED", label: "Thành công", count: stats.data.successfulAuctions },
      { status: "FAILED", label: "Không thành công", count: stats.data.failedAuctions },
    ] as const;

    return <>
      <div className="shop-auction-stats" aria-label="Thống kê đấu giá">
        {counts.map(({ status, label, count }) => (
          <Link className="shop-auction-stat" key={status} href={shopAuctionHref(sellerId, status)}>
            <strong>{count?.toLocaleString("vi-VN") ?? "—"}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>
      <p className="status-note">{successRateText(stats.data)}</p>
    </>;
  }

  return (
    <div className="product-detail-seller-facts" aria-label="Thống kê đấu giá">
      <span>{successRateText(stats.data)}</span>
      <span>{stats.data.successfulAuctions} thành công</span>
      <span>{stats.data.failedAuctions} không thành công</span>
    </div>
  );
}

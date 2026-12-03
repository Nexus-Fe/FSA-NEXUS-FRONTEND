import { ROUTES } from "@/constants/routes";

export type SellerAuctionStatistics = {
  sellerId: string;
  successfulAuctions: number;
  failedAuctions: number;
  completedAuctions: number;
  successRate: number | null;
  totalAuctions?: number;
  runningAuctions?: number;
};

export const shopAuctionStatuses = [
  { value: "ALL", label: "Tất cả" },
  { value: "RUNNING", label: "Đang diễn ra" },
  { value: "SETTLED", label: "Thành công" },
  { value: "FAILED", label: "Không thành công" },
  { value: "SCHEDULED", label: "Sắp diễn ra" },
  { value: "ENDED", label: "Đã kết thúc" },
  { value: "CANCELLED", label: "Đã hủy" },
] as const;

export type ShopAuctionStatus = (typeof shopAuctionStatuses)[number]["value"];

export function parseShopAuctionStatus(value: string | null): ShopAuctionStatus {
  return shopAuctionStatuses.find(status => status.value === value?.toUpperCase())?.value ?? "ALL";
}

export function shopAuctionHref(sellerId: string, status: ShopAuctionStatus = "ALL"): string {
  return `${ROUTES.catalog.shop(sellerId)}?${new URLSearchParams({ tab: "auction-list", status })}`;
}

/** Share of the seller's finished auctions that sold. The back end sends `null` when there is nothing to divide by. */
export function successRateText(stats: Pick<SellerAuctionStatistics, "completedAuctions" | "successRate">): string {
  if (!stats.completedAuctions || stats.successRate === null || stats.successRate === undefined) return "Chưa có phiên kết thúc";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(stats.successRate)}% phiên bán thành công`;
}

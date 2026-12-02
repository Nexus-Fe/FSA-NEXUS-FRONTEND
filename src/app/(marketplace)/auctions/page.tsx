import { redirect } from "next/navigation";
import { AuctionListScreenClient } from "@/components/client/ClientScreens";
import { parseShopAuctionStatus, shopAuctionHref } from "@/features/auction/seller-stats";
import { isAuctionId } from "@/features/auction/validation";

export default async function AuctionsPage({ searchParams }: {
  searchParams: Promise<{ sellerId?: string | string[]; status?: string | string[] }>;
}) {
  const { sellerId, status } = await searchParams;
  if (typeof sellerId === "string" && isAuctionId(sellerId) && sellerId !== "00000000-0000-0000-0000-000000000000") {
    redirect(shopAuctionHref(sellerId, parseShopAuctionStatus(typeof status === "string" ? status : null)));
  }

  return <div className="buyer-glass-page auction-switch-page"><AuctionListScreenClient /></div>;
}

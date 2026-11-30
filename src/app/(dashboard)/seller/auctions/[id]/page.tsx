import { notFound } from "next/navigation";
import { SellerAuctionDetailScreen } from "@/features/auction/SellerAuctionDetailScreen";
import { isAuctionId } from "@/features/auction/validation";

export default async function SellerAuctionPage({ params, searchParams }: PageProps<"/seller/auctions/[id]">) {
  const { id } = await params;
  if (!isAuctionId(id)) notFound();
  const { edit } = await searchParams;
  return <SellerAuctionDetailScreen auctionId={id} requestedEdit={edit === "1"} />;
}

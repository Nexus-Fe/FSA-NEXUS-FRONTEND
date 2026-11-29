import { notFound, redirect } from "next/navigation";
import { ROUTES } from "@/constants/routes";
import { isAuctionId } from "@/features/auction/validation";

export default async function SellerAuctionEditPage({ params }: PageProps<"/seller/auctions/[id]/edit">) {
  const { id } = await params;
  if (!isAuctionId(id)) notFound();
  redirect(`${ROUTES.seller.auction(id)}?edit=1`);
}

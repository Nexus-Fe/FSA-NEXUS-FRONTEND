import { notFound } from "next/navigation";
import { SellerAuctionOrderDetail } from "@/features/auction/SellerAuctionOrderDetail";
import { isAuctionId } from "@/features/auction/validation";

export default async function SellerAuctionOrderDetailPage({
  params, searchParams,
}: PageProps<"/seller/auction-orders/[id]">) {
  const { id } = await params;
  if (!isAuctionId(id)) notFound();
  const { shipping } = await searchParams;
  return <SellerAuctionOrderDetail orderId={id} openShipping={shipping === "1"} />;
}

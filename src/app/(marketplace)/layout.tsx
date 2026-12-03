import type { ReactNode } from "react";
import { AuctionResultNotifications } from "@/features/auction/AuctionResultNotifications";
import { BuyerShellClient } from "@/components/client/ClientShells";

export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  return <BuyerShellClient>{children}<AuctionResultNotifications /></BuyerShellClient>;
}

import { parsePayload } from "@/features/notification/notification-target";
import type { NotificationItem } from "@/features/notification/types";
import type { WinnerOffer } from "./types";

export type AuctionResultNotification = {
  item: NotificationItem | null;
  offerPrice?: number;
  auctionId: string;
  outcome: "winner" | "runner-up" | "loser";
  waitingForApproval: boolean;
  offerId: string | null;
};

const auctionIdentifier = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function auctionResultNotification(item: NotificationItem, now = Date.now()): AuctionResultNotification | null {
  if (item.isRead) return null;
  const payload = parsePayload(item.payload);
  const auctionId = payload?.auctionId;
  if (typeof auctionId !== "string" || !auctionIdentifier.test(auctionId)) return null;
  const type = item.notificationType ?? payload?.type;
  if (type === "AuctionWinnerOffer") {
    const offerId = payload?.offerId;
    const expiresAt = payload?.expiresAt;
    if (typeof offerId !== "string" || !auctionIdentifier.test(offerId) ||
        typeof expiresAt !== "string" || !(Date.parse(expiresAt) > now)) return null;
    return { item, auctionId, outcome: "runner-up", waitingForApproval: false, offerId,
      offerPrice: typeof payload?.amount === "number" ? payload.amount : undefined };
  }

  const outcome = type === "AuctionWon" ? "winner"
    : type === "AuctionDeposit" && payload?.status === "OnHold" ? "runner-up"
    : type === "AuctionDeposit" && payload?.status === "Lost" ? "loser"
    : null;
  return outcome && { item, auctionId, outcome, waitingForApproval: payload?.status === "AwaitingSellerApproval", offerId: null };
}

export function auctionResultNotificationKey(userId: string, auctionId: string, offerId: string | null = null): string {
  return `nexus:auction-outcome:${auctionId.toLowerCase()}:${userId.toLowerCase()}:${offerId ? `offer:${offerId.toLowerCase()}` : "ended"}`;
}

export function pendingAuctionOfferNotice(offer: WinnerOffer, now = Date.now()): AuctionResultNotification | null {
  if (offer.status.toUpperCase() !== "PENDING" || offer.isExpired ||
      !(Date.parse(offer.expiresAt) > now) || !auctionIdentifier.test(offer.auctionId) ||
      !auctionIdentifier.test(offer.offerId)) return null;

  return {
    item: null, auctionId: offer.auctionId, outcome: "runner-up", waitingForApproval: false,
    offerId: offer.offerId, offerPrice: offer.amount,
  };
}

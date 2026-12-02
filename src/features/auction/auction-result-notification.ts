import { parsePayload } from "@/features/notification/notification-target";
import type { NotificationItem } from "@/features/notification/types";

export type AuctionResultNotification = {
  item: NotificationItem;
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
  const type = payload?.type ?? item.notificationType;
  if (type === "AuctionWinnerOffer") {
    const offerId = payload?.offerId;
    const expiresAt = payload?.expiresAt;
    if (typeof offerId !== "string" || !auctionIdentifier.test(offerId) ||
        typeof expiresAt !== "string" || !(Date.parse(expiresAt) > now)) return null;
    return { item, auctionId, outcome: "runner-up", waitingForApproval: false, offerId };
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

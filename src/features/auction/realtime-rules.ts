/** Rules for what the auction room does with a pushed event. The hub only pushes; the room's own data still comes from the API. */

export type BidPlacedEvent = { auctionId: string; bidId: string; amount: number; currentPriceAmount: number; bidCount: number; scheduledEndAt: string; extensionCount: number; rowVersion?: number; isReserveMet?: boolean; buyNowAvailable?: boolean };
export type StatusChangedEvent = { auctionId: string; status: string; reason?: string | null };

export function asBidPlaced(payload: unknown): BidPlacedEvent | null {
  const value = payload as Partial<BidPlacedEvent> | null;
  if (!value || typeof value.auctionId !== "string" || typeof value.bidId !== "string" || typeof value.amount !== "number") return null;
  return value as BidPlacedEvent;
}

/** Someone else bid higher than the bid this buyer placed last: the buyer is no longer leading. */
export function isOutbid(event: Pick<BidPlacedEvent, "bidId" | "amount">, myLastBid: { bidId: string; amount: number } | null): boolean {
  return Boolean(myLastBid && event.bidId !== myLastBid.bidId && event.amount > myLastBid.amount);
}

export function outbidText(amount: number): string {
  return `Bạn vừa bị vượt giá: có lượt đặt ${new Intl.NumberFormat("vi-VN").format(amount)} ₫. Hãy đặt giá mới nếu bạn vẫn muốn mua.`;
}

type RoomBid = { bidId: string; sequenceNo: number; bidderId: string; amount: number; isInvalidated?: boolean };

export function latestOutbid(bids: readonly RoomBid[], userId: string, placed?: RoomBid | null) {
  const currentPlaced = placed && !bids.some((bid) => bid.bidId === placed.bidId) ? placed : null;
  const mine = [currentPlaced, ...bids].reduce<RoomBid | null>((latest, bid) =>
    bid && !bid.isInvalidated && bid.bidderId.toLowerCase() === userId.toLowerCase() &&
    (!latest || bid.sequenceNo > latest.sequenceNo) ? bid : latest, null);
  if (!mine) return null;
  const higher = bids.reduce<RoomBid | null>((latest, bid) =>
    !bid.isInvalidated && bid.sequenceNo > mine.sequenceNo && (!latest || bid.sequenceNo > latest.sequenceNo)
      ? bid : latest, null);
  return higher && higher.bidderId.toLowerCase() !== userId.toLowerCase() && higher.amount > mine.amount
    ? { bidId: mine.bidId, amount: higher.amount }
    : null;
}

/** The room refreshes every 5 seconds without realtime; with a live connection a slower safety refresh is enough. */
export function refreshIntervalMs(connected: boolean): number {
  return connected ? 30_000 : 5_000;
}

/** The extension notice: a bid inside the anti-sniping window pushed the end time later. */
export function extensionChanged(previousCount: number, event: Pick<BidPlacedEvent, "extensionCount">): boolean {
  return event.extensionCount > previousCount;
}

/** Minimum valid next bid matching BE `BidRules.MinNextBid`: `(currentPrice ?? startPrice) + bidStep`. */
export function minNextBidAmount(
  startPrice: number,
  bidStep: number,
  currentPrice: number | null | undefined,
): number {
  return (currentPrice ?? startPrice) + bidStep;
}

/** Quick-bid options (+1, +2, +5 bid steps from the current price, or from startPrice on the first bid). */
export function quickBidChoices(
  startPrice: number,
  bidStep: number,
  currentPrice: number | null | undefined,
): { label: string; value: number }[] {
  const base = currentPrice ?? startPrice;
  return [
    { label: "+1 bước giá", value: base + bidStep },
    { label: "+2 bước giá", value: base + 2 * bidStep },
    { label: "+5 bước giá", value: base + 5 * bidStep },
  ];
}

export const QUICK_BID_STEPS = [1, 2, 5, 10] as const;

export function parsePositiveBidInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Accumulates quick-bid steps onto the current draft amount when it is already >= basePrice,
 * or starts from basePrice + stepsToAdd * bidStep otherwise.
 */
export function accumulateQuickBid({
  currentInputAmount,
  basePrice,
  bidStep,
  stepsToAdd,
}: {
  currentInputAmount: number | null | undefined;
  basePrice: number;
  bidStep: number;
  stepsToAdd: number;
}): number {
  const anchor =
    currentInputAmount != null && Number.isFinite(currentInputAmount) && currentInputAmount >= basePrice
      ? currentInputAmount
      : basePrice;
  return anchor + stepsToAdd * bidStep;
}

export type BidIncrementSummary = {
  addedAmount: number;
  steps: number;
  isExactStep: boolean;
  stepsLabel: string;
};

/** Describes how many bid steps and how much VND the current draft bid adds above basePrice. */
export function describeBidIncrement({
  inputAmount,
  basePrice,
  bidStep,
}: {
  inputAmount: number | null | undefined;
  basePrice: number;
  bidStep: number;
}): BidIncrementSummary | null {
  if (inputAmount == null || !Number.isFinite(inputAmount) || inputAmount <= basePrice) return null;
  const addedAmount = inputAmount - basePrice;
  if (bidStep <= 0) {
    return { addedAmount, steps: 0, isExactStep: false, stepsLabel: "Tùy chỉnh" };
  }
  const isExactStep = addedAmount % bidStep === 0;
  const steps = addedAmount / bidStep;
  const formattedSteps = isExactStep
    ? String(steps)
    : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(steps);
  return {
    addedAmount,
    steps,
    isExactStep,
    stepsLabel: isExactStep ? `+${formattedSteps} bước giá` : `~+${formattedSteps} bước giá`,
  };
}

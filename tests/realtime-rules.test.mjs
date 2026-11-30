import assert from "node:assert/strict";
import test from "node:test";
import { accumulateQuickBid, asBidPlaced, describeBidIncrement, extensionChanged, isOutbid, latestOutbid, minNextBidAmount, outbidText, parsePositiveBidInput, quickBidChoices, refreshIntervalMs } from "../src/features/auction/realtime-rules.ts";

test("an event is accepted only with the fields the room needs", () => {
  assert.ok(asBidPlaced({ auctionId: "a", bidId: "b", amount: 5 }));
  assert.equal(asBidPlaced({ auctionId: "a" }), null);
  assert.equal(asBidPlaced(null), null);
  assert.equal(asBidPlaced("x"), null);
});

test("the buyer is outbid only by another bid that is higher than their own last bid", () => {
  const mine = { bidId: "me", amount: 1_000_000 };
  assert.equal(isOutbid({ bidId: "other", amount: 1_050_000 }, mine), true);
  assert.equal(isOutbid({ bidId: "me", amount: 1_000_000 }, mine), false, "my own bid echoed back");
  assert.equal(isOutbid({ bidId: "other", amount: 900_000 }, mine), false);
  assert.equal(isOutbid({ bidId: "other", amount: 1_050_000 }, null), false, "no bid placed yet");
  assert.match(outbidText(1_050_000), /vượt giá/);
});

test("a live connection slows the safety refresh; no connection keeps the 5 second refresh", () => {
  assert.equal(refreshIntervalMs(false), 5000);
  assert.equal(refreshIntervalMs(true), 30000);
});

test("a refreshed room identifies which buyer bid was exceeded from saved history", () => {
  const mine = { bidId: "my-bid", bidderId: "buyer", sequenceNo: 2, amount: 100 };
  const other = { bidId: "other-bid", bidderId: "masked", sequenceNo: 3, amount: 110 };
  assert.deepEqual(latestOutbid([other, mine], "buyer"), { bidId: "my-bid", amount: 110 });
  assert.deepEqual(latestOutbid([other], "buyer", mine), { bidId: "my-bid", amount: 110 });
  assert.equal(latestOutbid([other, mine], "guest"), null);
  assert.equal(latestOutbid([{ ...other, bidderId: "buyer" }, mine], "buyer"), null);
  assert.equal(latestOutbid([{ ...other, isInvalidated: true }, mine], "buyer"), null);
  assert.equal(latestOutbid([other, { ...mine, isInvalidated: true }], "buyer", mine), null);
});

test("an extension is noticed when the count goes up", () => {
  assert.equal(extensionChanged(0, { extensionCount: 1 }), true);
  assert.equal(extensionChanged(2, { extensionCount: 2 }), false);
});

test("first bid must be at least startPrice + bidStep, matching BE BidRules.MinNextBid", () => {
  assert.equal(minNextBidAmount(1_000_000, 50_000, null), 1_050_000);
  assert.equal(minNextBidAmount(0, 50_000, null), 50_000);
  assert.equal(minNextBidAmount(1_000_000, 50_000, 1_200_000), 1_250_000);

  const firstChoices = quickBidChoices(1_000_000, 50_000, null);
  assert.deepEqual(firstChoices.map((c) => c.value), [1_050_000, 1_100_000, 1_250_000]);
  assert.equal(firstChoices.some((c) => c.value === 1_000_000), false);

  const nextChoices = quickBidChoices(1_000_000, 50_000, 1_200_000);
  assert.deepEqual(nextChoices.map((c) => c.value), [1_250_000, 1_300_000, 1_450_000]);
});

test("cumulative quick-bid adds steps onto the current draft and describes added steps & money", () => {
  const basePrice = 500_000;
  const bidStep = 20_000;

  // Empty input + click +1 => 520,000 (+1 step, +20k)
  const first = accumulateQuickBid({ currentInputAmount: parsePositiveBidInput(""), basePrice, bidStep, stepsToAdd: 1 });
  assert.equal(first, 520_000);
  assert.deepEqual(describeBidIncrement({ inputAmount: first, basePrice, bidStep }), {
    addedAmount: 20_000,
    steps: 1,
    isExactStep: true,
    stepsLabel: "+1 bước giá",
  });

  // Click +1 again => 540,000 (+2 steps, +40k)
  const second = accumulateQuickBid({ currentInputAmount: first, basePrice, bidStep, stepsToAdd: 1 });
  assert.equal(second, 540_000);
  assert.deepEqual(describeBidIncrement({ inputAmount: second, basePrice, bidStep }), {
    addedAmount: 40_000,
    steps: 2,
    isExactStep: true,
    stepsLabel: "+2 bước giá",
  });

  // Click +2, +5, +10 cumulatively => +4 (+80k), +9 (+180k), +19 (+380k)
  const third = accumulateQuickBid({ currentInputAmount: second, basePrice, bidStep, stepsToAdd: 2 });
  assert.equal(third, 580_000);
  const fourth = accumulateQuickBid({ currentInputAmount: third, basePrice, bidStep, stepsToAdd: 5 });
  assert.equal(fourth, 680_000);
  const fifth = accumulateQuickBid({ currentInputAmount: fourth, basePrice, bidStep, stepsToAdd: 10 });
  assert.equal(fifth, 880_000);
  assert.deepEqual(describeBidIncrement({ inputAmount: fifth, basePrice, bidStep }), {
    addedAmount: 380_000,
    steps: 19,
    isExactStep: true,
    stepsLabel: "+19 bước giá",
  });

  // If the auction price jumped above the user's stale draft (e.g. 540k < new base 600k), clicking +1 restarts from 600k + 20k
  const afterOutbid = accumulateQuickBid({ currentInputAmount: 540_000, basePrice: 600_000, bidStep, stepsToAdd: 1 });
  assert.equal(afterOutbid, 620_000);
  assert.equal(describeBidIncrement({ inputAmount: 540_000, basePrice: 600_000, bidStep }), null);

  // Manual non-step increment (e.g. +30k on 20k step => ~+1,5 bước giá)
  const manual = describeBidIncrement({ inputAmount: 530_000, basePrice, bidStep });
  assert.equal(manual?.addedAmount, 30_000);
  assert.equal(manual?.isExactStep, false);
  assert.equal(manual?.stepsLabel, "~+1,5 bước giá");
});

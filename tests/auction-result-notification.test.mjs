import assert from "node:assert/strict";
import test from "node:test";
import { auctionResultNotification, auctionResultNotificationKey } from "../src/features/auction/auction-result-notification.ts";
import { describeOutcome } from "../src/features/auction/auction-outcome.ts";

const auctionId = "7635fe60-b88b-4c53-9984-283577e49871";
const item = (type, status, isRead = false) => ({
  id: "notice", isRead, notificationType: type, payload: JSON.stringify({ type, status, auctionId }),
});

test("initial results distinguish the three ranks and ignore follow-up or read notices", () => {
  assert.equal(auctionResultNotification(item("AuctionWon"))?.outcome, "winner");
  assert.equal(auctionResultNotification(item("AuctionDeposit", "OnHold"))?.outcome, "runner-up");
  assert.equal(auctionResultNotification(item("AuctionDeposit", "Lost"))?.outcome, "loser");
  assert.equal(auctionResultNotification(item("AuctionDeposit", "SellerClosed")), null);
  assert.equal(auctionResultNotification(item("AuctionWon", null, true)), null);
});

test("result popups have one key per account and auction", () => {
  assert.equal(auctionResultNotificationKey("BUYER", auctionId.toUpperCase()), `nexus:auction-outcome:${auctionId}:buyer:ended`);
  assert.notEqual(auctionResultNotificationKey("buyer-1", auctionId), auctionResultNotificationKey("buyer-2", auctionId));
});

test("the runner-up only receives an explanation while the first winner has the payment window", () => {
  const outcome = (status) => describeOutcome({
    phase: "AWAITING_WINNER_PAYMENT", myDeposit: { status: "Authorized" },
    secondChance: { bidderId: "runner", status },
  }, "runner");
  assert.equal(outcome("WaitingForWinner").waitingForWinner, true);
  assert.equal(outcome("WaitingForWinner").hasOffer, false);
  assert.match(outcome("WaitingForWinner").nextStep, /Cọc được giữ để bảo lưu cơ hội mua/);
  assert.match(outcome("SellerClosed").nextStep, /Người bán/);
  assert.equal(outcome("Declined").waitingForWinner, false);
});

test("a former winner sees a forfeiture even before Wallet divides the held deposit", () => {
  const outcome = describeOutcome({ phase: "AWAITING_RUNNER_UP_PAYMENT", myDeposit: { status: "Authorized", forfeited: true } }, "first");
  assert.equal(outcome.lostRight, true);
  assert.match(outcome.nextStep, /mất khoản cọc/);
});


test("a live invitation has a distinct popup key and expired offers are ignored", () => {
  const offerId = "4dde3055-2864-4605-93ca-cd100e8dc52e";
  const now = Date.parse("2026-12-02T12:00:00Z");
  const invitation = {
    ...item("AuctionWinnerOffer"),
    payload: JSON.stringify({ auctionId, offerId, expiresAt: "2026-12-03T12:00:00Z" }),
  };
  const notice = auctionResultNotification(invitation, now);
  assert.equal(notice.outcome, "runner-up");
  assert.equal(notice.offerId, offerId);
  assert.notEqual(auctionResultNotificationKey("buyer", auctionId, notice.offerId), auctionResultNotificationKey("buyer", auctionId));
  assert.equal(auctionResultNotification(invitation, now + 86_400_000), null);
});

test("an opened offer explains the 24-hour payment window and refund option", () => {
  const outcome = describeOutcome({
    phase: "SECOND_CHANCE_OFFERED",
    secondChance: { bidderId: "runner", status: "Offered" },
  }, "runner");
  assert.equal(outcome.hasOffer, true);
  assert.match(outcome.nextStep, /24 giờ/);
  assert.match(outcome.nextStep, /cọc sẽ được hoàn lại/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { describeBuyNowFailure, canOfferBuyNow, shouldOfferBuyNowBeforeBid, buyNowSuccessText, buyNowConfirmText } from "../src/features/auction/buy-now-outcome.ts";
import { validateAuctionPrices, validateBidStep, parseOptionalAmount, describeAuctionPriceFailure } from "../src/features/auction/auction-prices.ts";
import { mayAnswerBelowReserve, declineConsequence, describeReserveApprovalFailure } from "../src/features/auction/reserve-approval.ts";
import { canWatchAuction } from "../src/features/auction/watch.ts";
import { parseShopAuctionStatus, shopAuctionHref, successRateText } from "../src/features/auction/seller-stats.ts";
import { computeAuctionMilestones } from "../src/features/auction/auction-milestones.ts";
import { buyerOutcomePrice, describeOutcome } from "../src/features/auction/auction-outcome.ts";
import { describeAuctionOrderAmounts, parseSavedAuctionShipping, validateAuctionShipping } from "../src/features/auction/auction-payment-view.ts";

const api = (status, errorCode) => ({ status, errorCode });

test("Buy Now says the money is locked, never that it is paid", () => {
  assert.match(buyNowSuccessText(), /khóa trong ví/);
  assert.doesNotMatch(buyNowSuccessText(), /đã được trả đủ|đã thanh toán/i);
  assert.match(buyNowConfirmText("1.000.000 ₫"), /chưa phải thanh toán/);
});

test("a lost answer on Buy Now keeps the key and asks to check; a refusal is definite", () => {
  for (const cause of [new TypeError("fetch failed"), api(undefined), api(502), api(503)]) {
    const f = describeBuyNowFailure(cause);
    assert.equal(f.unknownOutcome, true);
    assert.match(f.message, /Chưa xác định/);
  }
  const low = describeBuyNowFailure(api(409, "INSUFFICIENT_AVAILABLE_BALANCE"));
  assert.equal(low.unknownOutcome, false);
  assert.equal(low.needsTopUp, true);
  assert.equal(describeBuyNowFailure(api(409, "CONCURRENT_UPDATE")).reload, true);
  assert.equal(describeBuyNowFailure(api(409, "BUY_NOW_NOT_AVAILABLE")).reload, true);
  assert.equal(describeBuyNowFailure(api(409, "BUY_NOW_NOT_AVAILABLE")).unknownOutcome, false);
});

test("Buy Now is offered only while the server allows it, to a bidder who is not the seller", () => {
  const base = { buyNowAvailable: true, buyNowPriceAmount: 2_000_000, status: "RUNNING", sellerId: "s", userId: "b", canBid: true };
  assert.equal(canOfferBuyNow(base), true);
  assert.equal(canOfferBuyNow({ ...base, buyNowAvailable: false }), false);
  assert.equal(canOfferBuyNow({ ...base, status: "ENDED" }), false);
  assert.equal(canOfferBuyNow({ ...base, userId: "s" }), false);
  assert.equal(canOfferBuyNow({ ...base, userId: null }), false);
  assert.equal(canOfferBuyNow({ ...base, canBid: false }), false);
});

test("prices: reserve >= start, buy now above reserve (or above start without one)", () => {
  assert.equal(validateAuctionPrices({ start: 1_000_000 }), null);
  assert.equal(validateAuctionPrices({ start: 1_000_000, reserve: 1_200_000, buyNow: 1_500_000 }), null);
  assert.ok(validateAuctionPrices({ start: 1_000_000, reserve: 900_000 }));
  assert.ok(validateAuctionPrices({ start: 1_000_000, reserve: 1_200_000, buyNow: 1_200_000 }));
  assert.ok(validateAuctionPrices({ start: 1_000_000, buyNow: 1_000_000 }));
  assert.ok(validateAuctionPrices({ start: 1_000_000, reserve: -5 }));
  assert.ok(validateAuctionPrices({ start: 1_000_000, buyNow: 2_000_000.555 }));
  assert.equal(parseOptionalAmount(" "), null);
  assert.equal(parseOptionalAmount("1500000"), 1_500_000);
});

test("bid step must be a positive multiple of one thousand VND", () => {
  assert.equal(validateBidStep(1_000), null);
  assert.equal(validateBidStep(50_000), null);
  assert.match(validateBidStep(1_234) ?? "", /1\.000/);
  assert.ok(validateBidStep(0));
  assert.ok(validateBidStep(1_000.5));
});

test("price refusals from the back end have their own text; other errors fall through", () => {
  assert.match(describeAuctionPriceFailure(api(422, "INVALID_PRICE_RELATION")) ?? "", /Quan hệ/);
  assert.match(describeAuctionPriceFailure(api(400, "VAL_INVALID_PRICE")) ?? "", /không hợp lệ/);
  assert.equal(describeAuctionPriceFailure(api(500, undefined)), null);
});

test("selling below the reserve: the choice shows only when the result says so", () => {
  const ended = { status: "ENDED", phase: "AWAITING_WINNER_PAYMENT", hasWinner: true, orderId: null };
  assert.equal(mayAnswerBelowReserve({ ...ended, settlement: { awaitingSellerApproval: true, settlementStatus: "PENDING" } }), true);
  assert.equal(mayAnswerBelowReserve({ ...ended, settlement: { awaitingSellerApproval: false, settlementStatus: "PENDING" } }), false);
  assert.equal(mayAnswerBelowReserve({ ...ended, status: "RUNNING", settlement: { awaitingSellerApproval: true, settlementStatus: "PENDING" } }), false);
});

test("the third decline in a row is warned about as a 14 day lock", () => {
  assert.match(declineConsequence(0), /lần từ chối đầu tiên/);
  assert.match(declineConsequence(1), /thứ 2/);
  assert.match(declineConsequence(2), /khóa 14 ngày/);
  assert.match(describeReserveApprovalFailure(api(409, "SELLER_APPROVAL_EXPIRED")), /quá hạn/);
});

test("runner-up invitation explains why the deposit remains held", () => {
  const result = { phase: "SECOND_CHANCE_OFFERED", winnerId: "first", myDeposit: { status: "AUTHORIZED" }, secondChance: { bidderId: "second", status: "OFFERED" } };
  const outcome = describeOutcome(result, "second");
  assert.equal(outcome.hasOffer, true);
  assert.match(outcome.nextStep, /cọc.*giữ.*lời mời người về nhì/i);
});

test("the watch button is for a signed-in bidder who is not the seller", () => {
  assert.equal(canWatchAuction({ userId: "b", sellerId: "s", canBid: true }), true);
  assert.equal(canWatchAuction({ userId: "s", sellerId: "s", canBid: true }), false);
  assert.equal(canWatchAuction({ userId: null, sellerId: "s", canBid: true }), false);
  assert.equal(canWatchAuction({ userId: "b", sellerId: "s", canBid: false }), false);
});

test("the success rate reads sensibly with and without finished auctions", () => {
  assert.match(successRateText({ completedAuctions: 239, successRate: 21.76 }), /21,8%/);
  assert.equal(successRateText({ completedAuctions: 0, successRate: null }), "Chưa có phiên kết thúc");
});

test("auction milestones advance a failed auction to 'Đã kết thúc' instead of stopping at 'Đang diễn ra'", () => {
  const noBidsFailed = computeAuctionMilestones({
    status: "FAILED",
    approvedAt: "2026-11-30T08:00:00Z",
    startedAt: "2026-11-30T09:00:00Z",
    endedAt: "2026-11-30T10:00:00Z",
  });
  assert.equal(noBidsFailed.badgeLabel, "Phiên không thành công");
  assert.equal(noBidsFailed.steps[0].isDone, true);
  assert.equal(noBidsFailed.steps[1].isDone, true);
  assert.equal(noBidsFailed.steps[2].label, "Đã kết thúc");
  assert.equal(noBidsFailed.steps[2].isCurrent, true);
  assert.equal(noBidsFailed.steps[1].isCurrent, false);

  const paymentFailed = computeAuctionMilestones({
    status: "FAILED",
    approvedAt: "2026-11-30T08:00:00Z",
    startedAt: "2026-11-30T09:00:00Z",
    endedAt: "2026-11-30T10:00:00Z",
    orders: [{ status: "Cancelled", paymentFailed: true }],
    resultPhase: "FAILED",
  });
  assert.equal(paymentFailed.badgeLabel, "Thanh toán thất bại");
  assert.equal(paymentFailed.steps[2].isCurrent, true);

  const failedBeforeStart = computeAuctionMilestones({
    status: "FAILED",
    approvedAt: null,
    startedAt: null,
    endedAt: null,
  });
  assert.equal(failedBeforeStart.badgeLabel, "Không được duyệt");
  assert.equal(failedBeforeStart.steps[1].isDone, false);
  assert.equal(failedBeforeStart.steps[2].isCurrent, false);
});

test("auction payment view parses saved JSON shipping address and validates GHN fields", () => {
  const saved = parseSavedAuctionShipping(
    JSON.stringify({
      fullName: "Nguyễn Văn A",
      phoneNumber: "0901234567",
      addressLine: "123 Lê Lợi",
      wardName: "Phường Bến Nghé",
      districtName: "Quận 1",
      provinceName: "TP. Hồ Chí Minh",
      provinceId: 202,
      ghnDistrictId: 1442,
      ghnWardCode: "20101",
    }),
  );
  assert.ok(saved);
  assert.equal(saved.form.fullName, "Nguyễn Văn A");
  assert.equal(saved.ghn.provinceId, 202);
  assert.equal(saved.ghn.districtId, 1442);
  assert.equal(saved.ghn.wardCode, "20101");
  assert.match(saved.formattedLine, /123 Lê Lợi, Phường Bến Nghé, Quận 1, TP\. Hồ Chí Minh/);

  const invalid = validateAuctionShipping(
    { fullName: "A", phoneNumber: "123", addressLine: "abc" },
    { provinceId: null, provinceName: "", districtId: null, districtName: "", wardCode: "", wardName: "" },
  );
  assert.ok(invalid.fullName);
  assert.ok(invalid.phoneNumber);
  assert.ok(invalid.addressLine);
  assert.ok(invalid.province);
  assert.ok(invalid.district);
  assert.ok(invalid.ward);

  const valid = validateAuctionShipping(saved.form, saved.ghn);
  assert.deepEqual(valid, {});
});

test("auction order amount breakdown distinguishes BUY_NOW, WINNER, and pre-shipping subtotal", () => {
  const preShippingWinner = describeAuctionOrderAmounts({
    orderSource: "WINNER",
    winningAmount: 2_000_000,
    depositAmount: 200_000,
    remainingAmount: 1_800_000,
    shippingFeeAmount: null,
    totalAmount: null,
  });
  assert.equal(preShippingWinner.isBuyNow, false);
  assert.equal(preShippingWinner.hasShippingFee, false);
  assert.equal(preShippingWinner.hasTotalAmount, false);
  assert.equal(preShippingWinner.remainingGoodsAmount, 1_800_000);
  assert.equal(preShippingWinner.payableAmount, 1_800_000);
  assert.match(preShippingWinner.totalLabel, /chưa gồm phí ship/i);

  const buyNowWithShipping = describeAuctionOrderAmounts({
    orderSource: "BUY_NOW",
    winningAmount: 3_000_000,
    depositAmount: 3_000_000,
    remainingAmount: 0,
    shippingFeeAmount: 32_000,
    totalAmount: 32_000,
  });
  assert.equal(buyNowWithShipping.isBuyNow, true);
  assert.equal(buyNowWithShipping.sourceLabel, "Mua ngay");
  assert.equal(buyNowWithShipping.winningLabel, "Giá mua ngay");
  assert.match(buyNowWithShipping.depositLabel, /đã giữ/i);
  assert.equal(buyNowWithShipping.remainingGoodsAmount, 0);
  assert.equal(buyNowWithShipping.payableAmount, 32_000);
});

test("only a bid that strictly crosses Buy Now from below opens the choice", () => {
  assert.equal(shouldOfferBuyNowBeforeBid(900_000, 1_100_000, 1_000_000), true);
  assert.equal(shouldOfferBuyNowBeforeBid(900_000, 1_000_000, 1_000_000), false);
  assert.equal(shouldOfferBuyNowBeforeBid(900_000, 950_000, 1_000_000), false);
  assert.equal(shouldOfferBuyNowBeforeBid(1_000_000, 1_100_000, 1_000_000), false);
  assert.equal(shouldOfferBuyNowBeforeBid(1_100_000, 1_200_000, 1_000_000), false);
  assert.equal(shouldOfferBuyNowBeforeBid(900_000, 1_100_000, null), false);
});

test("shop auction cards preserve seller scope and the exact public status", () => {
  const seller = "7f44fdc1-6947-4f1f-a51f-a07f903e5465";
  for (const status of ["ALL", "RUNNING", "SETTLED", "FAILED"]) {
    const link = new URL(shopAuctionHref(seller, status), "https://example.test");
    assert.equal(link.pathname, `/shops/${seller}`);
    assert.equal(link.searchParams.get("tab"), "auction-list");
    assert.equal(parseShopAuctionStatus(link.searchParams.get("status")), status);
  }
  assert.equal(parseShopAuctionStatus("draft"), "ALL");
  assert.equal(parseShopAuctionStatus(null), "ALL");
});

test("runner-up sees their own offer price instead of the first winner's finalPriceAmount", () => {
  const runnerUpId = "runner-up-1";
  const baseResult = {
    auctionId: "auc-1",
    status: "ENDED",
    phase: "SECOND_CHANCE_OFFERED",
    winnerId: "winner-1",
    winningBidId: "bid-1",
    finalPriceAmount: 1_000_000_000,
    determinedAt: "2026-12-03T00:52:20Z",
    winner: null,
    winningAmount: 1_000_000_000,
    settlement: null,
    myDeposit: { status: "AUTHORIZED", amount: 40_000_000 },
    secondChance: {
      offerId: "offer-1",
      bidderId: runnerUpId,
      status: "OFFERED",
      offerPrice: 203_000_000,
      respondBy: "2026-12-04T00:58:04Z",
    },
    hasWinner: true,
    winnerDisplayName: null,
    orderId: null,
    paymentDeadlineAt: null,
    paidAt: null,
  };

  const offeredOutcome = describeOutcome(baseResult, runnerUpId);
  assert.equal(offeredOutcome.runnerUp, true);
  assert.equal(offeredOutcome.won, false);
  assert.equal(buyerOutcomePrice(baseResult, offeredOutcome), 203_000_000);

  const acceptedResult = {
    ...baseResult,
    phase: "AWAITING_RUNNER_UP_PAYMENT",
    winnerId: runnerUpId,
    finalPriceAmount: 203_000_000,
    winningAmount: 203_000_000,
    secondChance: { ...baseResult.secondChance, status: "ACCEPTED" },
  };
  const acceptedOutcome = describeOutcome(acceptedResult, runnerUpId);
  assert.equal(acceptedOutcome.runnerUp, true);
  assert.equal(acceptedOutcome.won, true);
  assert.equal(buyerOutcomePrice(acceptedResult, acceptedOutcome), 203_000_000);
});

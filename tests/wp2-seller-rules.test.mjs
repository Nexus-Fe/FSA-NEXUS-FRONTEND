import test from "node:test";
import assert from "node:assert/strict";
import { asAlertList, parseThreshold, sortLowStock } from "@/features/seller/inventory-alerts.ts";
import { canConfirmReturn, describeConfirmReturn } from "@/features/seller/return-rules.ts";

test("asAlertList accepts array, envelope and junk", () => {
  assert.deepEqual(asAlertList([1]), [1]);
  assert.deepEqual(asAlertList({ data: [2] }), [2]);
  assert.deepEqual(asAlertList(null), []);
});

test("parseThreshold validates whole numbers within range", () => {
  assert.deepEqual(parseThreshold(" 12 "), { value: 12 });
  assert.ok("error" in parseThreshold("-1"));
  assert.ok("error" in parseThreshold("1.5"));
  assert.ok("error" in parseThreshold("1000001"));
});

test("sortLowStock puts the emptiest first", () => {
  const a = { availableQuantity: 5, minStockThreshold: 10 };
  const b = { availableQuantity: 0, minStockThreshold: 10 };
  assert.equal(sortLowStock([a, b])[0], b);
});

test("canConfirmReturn looks at the last timeline step", () => {
  assert.equal(canConfirmReturn([{ status: "InTransit" }, { status: "Returning" }]), true);
  assert.equal(canConfirmReturn([{ status: "Returning" }, { status: "Delivered" }]), false);
  assert.equal(canConfirmReturn([]), false);
});

test("describeConfirmReturn separates repeat from first confirmation", () => {
  assert.equal(describeConfirmReturn({ code: "ALREADY_RETURNED" }).restored, false);
  assert.equal(describeConfirmReturn({ data: { restoredStock: 3 } }).restored, true);
});

import { asRefundPage, canDecideRefund, parseRejectReason } from "@/features/refunds/refund-rules.ts";

test("refund rules: only non-buyers decide a Requested refund", () => {
  assert.equal(canDecideRefund("seller", "Requested"), true);
  assert.equal(canDecideRefund("buyer", "Requested"), false);
  assert.equal(canDecideRefund("admin", "Completed"), false);
  assert.equal(canDecideRefund("seller", "WalletPending"), false, "already decided: it only waits for the wallet");
});

test("refund rules: reject reason is required and bounded", () => {
  assert.ok("error" in parseRejectReason("   "));
  assert.ok("error" in parseRejectReason("x".repeat(501)));
  assert.deepEqual(parseRejectReason(" hết hàng "), { value: "hết hàng" });
});

test("asRefundPage tolerates an envelope and junk", () => {
  assert.equal(asRefundPage({ data: { items: [{ id: "1" }], pagination: { totalPages: 3 } } }).pagination.totalPages, 3);
  assert.equal(asRefundPage(null).items.length, 0);
});

import { canToggle, changedPreferences, otherSessionCount, signedPoints, sortSessions, validateKycFile } from "@/features/account/account-rules.ts";

test("sessions: current first, then newest", () => {
  const list = sortSessions([{ sessionId: "a", lastActiveAt: "2026-01-01", isCurrent: false }, { sessionId: "b", lastActiveAt: "2026-02-01", isCurrent: false }, { sessionId: "c", lastActiveAt: "2025-01-01", isCurrent: true }]);
  assert.deepEqual(list.map((s) => s.sessionId), ["c", "b", "a"]);
  assert.equal(otherSessionCount(list), 2);
});

test("preferences: mandatory or disabled channel cannot toggle; only real changes are sent", () => {
  const rows = [
    { notificationType: "Otp", channelCode: "Email", isDisabled: false, isMandatory: true, isChannelDisabled: false },
    { notificationType: "AuctionStart", channelCode: "Push", isDisabled: false, isMandatory: false, isChannelDisabled: false },
    { notificationType: "AuctionStart", channelCode: "Email", isDisabled: true, isMandatory: false, isChannelDisabled: true },
  ];
  assert.equal(canToggle(rows[0]), false);
  assert.equal(canToggle(rows[2]), false);
  const edited = new Map([["Otp:Email", true], ["AuctionStart:Push", true], ["AuctionStart:Email", false]]);
  assert.deepEqual(changedPreferences(rows, edited), [{ notificationType: "AuctionStart", channelCode: "Push", isDisabled: true }]);
});

test("kyc file rules", () => {
  assert.equal(validateKycFile({ name: "a.JPG", size: 1000 }, true), null);
  assert.ok(validateKycFile(null, true));
  assert.equal(validateKycFile(null, false), null);
  assert.ok(validateKycFile({ name: "a.gif", size: 10 }, true));
  assert.ok(validateKycFile({ name: "a.pdf", size: 6 * 1024 * 1024 }, true));
  assert.equal(signedPoints(5), "+5");
  assert.equal(signedPoints(-3), "-3");
});

import { describeWarehouseRetry } from "@/features/staff/warehouse-retry-rules.ts";
test("warehouse retry messages", () => {
  assert.match(describeWarehouseRetry({ warehouseReady: true }), /sẵn sàng/);
  assert.match(describeWarehouseRetry({ warehouseReady: false }), /Chưa tạo được/);
});

import { nextShopFormKey, shopFormSavedKey } from "../src/features/seller/shop-form-key.ts";

test("the shop form keeps its key from the first edit on, so the first character typed is not lost", () => {
  const saved = '["Shop","0900","202","1442","20101","1 Le Loi"]';
  // not editing: the form follows the saved data
  assert.equal(nextShopFormKey("old", saved, false), saved);
  // the first edit: the key must be exactly what the form already has
  assert.equal(nextShopFormKey(saved, saved, true), saved);
});

test("a reload while the seller is editing does not change the form key; a save hands the form back to the saved data", () => {
  const before = '["Shop","0900","202","1442","20101","1 Le Loi"]';
  const reloaded = '["Shop","0900","202","1442","20101","2 Le Loi"]';
  assert.equal(nextShopFormKey(before, reloaded, true), before, "editing: keep the key");
  assert.equal(nextShopFormKey(before, reloaded, false), reloaded, "after the save: adopt the saved data");
});

test("every value the shop form starts from is part of the form key, so a reload that changes only one of them shows the saved text", () => {
  const saved = { shopName: "Shop", hotline: "0900", provinceId: "202", districtId: "1442", wardCode: "20101", streetAddress: "1 Le Loi" };
  for (const field of Object.keys(saved)) {
    assert.notEqual(shopFormSavedKey(saved), shopFormSavedKey({ ...saved, [field]: saved[field] + "x" }), `${field} is part of the key`);
  }
});

import { warehouseReadiness } from "../src/features/seller/warehouse-readiness.ts";

test("a warehouse is ready only with its province, district and ward; one made before the province id was kept must be saved again", () => {
  assert.equal(warehouseReadiness({ provinceId: 202, districtId: 1442, wardCode: "20101" }), "ready");
  assert.equal(warehouseReadiness({ districtId: 1442, wardCode: "20101" }), "incomplete");
  assert.equal(warehouseReadiness({ provinceId: null, districtId: 1442, wardCode: "20101" }), "incomplete");
  assert.equal(warehouseReadiness({ provinceId: 202, districtId: 1442, wardCode: " " }), "incomplete");
  assert.equal(warehouseReadiness(null), "none");
});

import {
  createInitialShopShowcaseState,
  MAX_PINNED_AUCTIONS,
  MAX_PINNED_PRODUCTS,
  resolveShowcaseAuctions,
  shopShowcaseReducer,
} from "../src/features/seller/shop-showcase-state.ts";

test("shopShowcaseReducer enforces max 6 pinned products, supports reordering, badges, product vouchers and reset", () => {
  let state = createInitialShopShowcaseState();
  for (let i = 1; i <= MAX_PINNED_PRODUCTS; i += 1) {
    state = shopShowcaseReducer(state, { type: "TOGGLE_PIN_PRODUCT", productId: `p-${i}`, defaultVoucherCode: i === 1 ? "SALE20K" : null });
  }
  assert.equal(state.config.featuredSection.pinnedProducts.length, MAX_PINNED_PRODUCTS);
  assert.equal(state.config.featuredSection.pinnedProducts[0].voucherCode, "SALE20K");

  // 7th product is rejected with a clear message
  const overflow = shopShowcaseReducer(state, { type: "TOGGLE_PIN_PRODUCT", productId: "p-7" });
  assert.equal(overflow.config.featuredSection.pinnedProducts.length, MAX_PINNED_PRODUCTS);
  assert.ok(overflow.error.includes("6"));

  // Move 2nd product up and update badge + voucher
  state = shopShowcaseReducer(state, { type: "MOVE_PRODUCT", index: 1, direction: "up" });
  assert.equal(state.config.featuredSection.pinnedProducts[0].productId, "p-2");
  state = shopShowcaseReducer(state, { type: "SET_PRODUCT_BADGE", productId: "p-2", badge: "BESTSELLER" });
  state = shopShowcaseReducer(state, { type: "SET_PRODUCT_VOUCHER", productId: "p-2", voucherCode: "TOP10" });
  assert.equal(state.config.featuredSection.pinnedProducts[0].badge, "BESTSELLER");
  assert.equal(state.config.featuredSection.pinnedProducts[0].voucherCode, "TOP10");

  // Reset restores baseline cleanly
  state = shopShowcaseReducer(state, { type: "RESET_DRAFT" });
  assert.equal(state.dirty, false);
  assert.equal(state.config.featuredSection.pinnedProducts.length, 0);
});

test("shopShowcaseReducer manages auctionSection settings, mode, max 6 pinned auctions, and reordering", () => {
  let state = createInitialShopShowcaseState();
  state = shopShowcaseReducer(state, { type: "SET_AUCTION_TITLE", title: "Đấu giá hôm nay" });
  state = shopShowcaseReducer(state, { type: "SET_AUCTION_DESCRIPTION", description: "Trả giá trực tiếp" });
  state = shopShowcaseReducer(state, { type: "SET_AUCTION_MODE", mode: "PINNED" });
  for (let i = 1; i <= MAX_PINNED_AUCTIONS; i += 1) {
    state = shopShowcaseReducer(state, { type: "TOGGLE_PIN_AUCTION", auctionId: `a-${i}` });
  }
  assert.equal(state.config.auctionSection.pinnedAuctionIds.length, MAX_PINNED_AUCTIONS);
  const overflow = shopShowcaseReducer(state, { type: "TOGGLE_PIN_AUCTION", auctionId: "a-7" });
  assert.equal(overflow.config.auctionSection.pinnedAuctionIds.length, MAX_PINNED_AUCTIONS);
  assert.ok(overflow.error.includes("6"));

  state = shopShowcaseReducer(state, { type: "MOVE_AUCTION", index: 1, direction: "up" });
  assert.equal(state.config.auctionSection.pinnedAuctionIds[0], "a-2");

  state = shopShowcaseReducer(state, { type: "TOGGLE_AUCTION_ENABLED", enabled: false });
  assert.equal(state.config.auctionSection.enabled, false);
});

test("resolveShowcaseAuctions handles AUTO_TODAY (running + scheduled today) and PINNED order", () => {
  const now = new Date(2026, 10, 30, 10, 0, 0);
  const todayStart = new Date(2026, 10, 30, 14, 0, 0).toISOString();
  const todayEnd = new Date(2026, 10, 30, 16, 0, 0).toISOString();
  const tomorrowStart = new Date(2026, 11, 1, 9, 0, 0).toISOString();
  const tomorrowEnd = new Date(2026, 11, 1, 11, 0, 0).toISOString();

  const auctions = [
    { auctionId: "a-sched-today", status: "SCHEDULED", scheduledStartAt: todayStart, scheduledEndAt: todayEnd },
    { auctionId: "a-running", status: "RUNNING", scheduledStartAt: todayStart, scheduledEndAt: todayEnd },
    { auctionId: "a-tomorrow", status: "SCHEDULED", scheduledStartAt: tomorrowStart, scheduledEndAt: tomorrowEnd },
    { auctionId: "a-ended", status: "ENDED", scheduledStartAt: todayStart, scheduledEndAt: todayEnd },
  ];

  const autoResolved = resolveShowcaseAuctions(
    auctions,
    { enabled: true, title: "", description: "", mode: "AUTO_TODAY", pinnedAuctionIds: [] },
    now,
  );
  assert.deepEqual(
    autoResolved.map((a) => a.auctionId),
    ["a-running", "a-sched-today"],
  );

  const pinnedResolved = resolveShowcaseAuctions(
    auctions,
    { enabled: true, title: "", description: "", mode: "PINNED", pinnedAuctionIds: ["a-tomorrow", "a-ended", "a-running"] },
    now,
  );
  assert.deepEqual(
    pinnedResolved.map((a) => a.auctionId),
    ["a-tomorrow", "a-running"],
  );

  const disabled = resolveShowcaseAuctions(
    auctions,
    { enabled: false, title: "", description: "", mode: "AUTO_TODAY", pinnedAuctionIds: [] },
    now,
  );
  assert.equal(disabled.length, 0);
});

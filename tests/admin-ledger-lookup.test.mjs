import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyIdentifierQuery,
  computeProjectedBalance,
  findExactUserMatch,
  normalizeLookupTerm,
  validateAdjustmentInput,
} from "../src/features/admin/finance/ledger-adjustment.ts";

test("classifyIdentifierQuery distinguishes empty, UUID, and email/username keywords", () => {
  assert.equal(classifyIdentifierQuery("   "), "empty");
  assert.equal(classifyIdentifierQuery("11111111-1111-1111-1111-111111111111"), "uuid");
  assert.equal(classifyIdentifierQuery("buyer@nexus.vn"), "keyword");
  assert.equal(classifyIdentifierQuery("@buyer_one"), "keyword");
});

test("normalizeLookupTerm strips only leading @ for username queries", () => {
  assert.equal(normalizeLookupTerm("  @seller_pro "), "seller_pro");
  assert.equal(normalizeLookupTerm("admin@nexus.vn"), "admin@nexus.vn");
});

test("findExactUserMatch matches by email, username (with or without @), or userId", () => {
  const users = [
    {
      id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      email: "Seller.Alpha@nexus.vn",
      username: "seller_alpha",
      firstName: "Alpha",
      lastName: "Shop",
    },
    {
      userId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      email: "buyer.beta@nexus.vn",
      username: "buyer_beta",
      firstName: "Beta",
      lastName: "Nguyen",
    },
  ];

  assert.equal(findExactUserMatch(users, "seller.alpha@nexus.vn")?.username, "seller_alpha");
  assert.equal(findExactUserMatch(users, "@BUYER_BETA")?.email, "buyer.beta@nexus.vn");
  assert.equal(findExactUserMatch(users, "buyer_beta")?.email, "buyer.beta@nexus.vn");
  assert.equal(findExactUserMatch(users, "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA")?.username, "seller_alpha");
  assert.equal(findExactUserMatch(users, "partial"), null);
});

test("validateAdjustmentInput enforces UUID, wallet presence, positive bounds, debit balance, and reason length", () => {
  const uid = "11111111-1111-1111-1111-111111111111";

  assert.equal(
    validateAdjustmentInput({
      resolvedUserId: "",
      amountInput: "10000",
      adjustmentType: "Credit",
      reason: "Test",
    }).ok,
    false,
  );

  assert.equal(
    validateAdjustmentInput({
      resolvedUserId: uid,
      amountInput: "10000",
      adjustmentType: "Credit",
      reason: "Test",
      walletExists: false,
    }).ok,
    false,
  );

  assert.equal(
    validateAdjustmentInput({
      resolvedUserId: uid,
      amountInput: "50000",
      adjustmentType: "Debit",
      reason: "Thu hồi tiền đối soát",
      availableBalance: 20000,
      walletExists: true,
    }).ok,
    false,
  );

  assert.equal(
    validateAdjustmentInput({
      resolvedUserId: uid,
      amountInput: "50000",
      adjustmentType: "Credit",
      reason: "ab",
      walletExists: true,
    }).ok,
    false,
  );

  const valid = validateAdjustmentInput({
    resolvedUserId: uid,
    amountInput: "150000",
    adjustmentType: "Credit",
    reason: "Bù tiền đối soát đơn hàng #123",
    availableBalance: 20000,
    walletExists: true,
  });
  assert.deepEqual(valid, {
    ok: true,
    amount: 150000,
    reason: "Bù tiền đối soát đơn hàng #123",
  });
});

test("computeProjectedBalance calculates credit and debit correctly", () => {
  assert.equal(computeProjectedBalance(100_000, "Credit", 25_000), 125_000);
  assert.equal(computeProjectedBalance(100_000, "Debit", 25_000), 75_000);
});

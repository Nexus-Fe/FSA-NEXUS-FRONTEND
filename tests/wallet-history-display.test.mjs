import assert from "node:assert/strict";
import { test } from "node:test";
import { walletHistoryDisplay } from "../src/features/wallet/wallet-history-display.ts";

const transaction = { id: "example", amount: 100000, status: "Success", createdAt: "2026-11-29T11:00:00Z" };

test("a Stripe top-up shows a positive change from zero", () => {
  const entry = walletHistoryDisplay({ ...transaction, type: "TopupStripe", paymentMethod: "Stripe", balanceBefore: 0, balanceAfter: 100000, balanceDelta: 100000 });
  assert.equal(entry.purpose, "Nạp tiền vào ví");
  assert.equal(entry.method, "Stripe");
  assert.equal(entry.before, "0 ₫");
  assert.equal(entry.delta, "+100.000 ₫");
  assert.equal(entry.direction, "credit");
});

test("a wallet order shows the actual debit and a zero resulting balance", () => {
  const entry = walletHistoryDisplay({ ...transaction, type: "PurchaseDebit", paymentMethod: "Wallet", balanceBefore: 100000, balanceAfter: 0, balanceDelta: -100000 });
  assert.equal(entry.method, "Ví Nexus");
  assert.equal(entry.after, "0 ₫");
  assert.equal(entry.delta, "−100.000 ₫");
  assert.equal(entry.direction, "debit");
});

test("a direct Stripe payment displays an external amount without a wallet debit", () => {
  const entry = walletHistoryDisplay({ ...transaction, type: "DirectGatewayPayment", paymentMethod: "Stripe", balanceBefore: 200000, balanceAfter: 200000, balanceDelta: 0 });
  assert.equal(entry.purpose, "Thanh toán trực tiếp đơn hàng");
  assert.equal(entry.method, "Stripe");
  assert.equal(entry.amount, "100.000 ₫");
  assert.equal(entry.before, entry.after);
  assert.equal(entry.delta, "0 ₫");
  assert.equal(entry.direction, null);
});

test("older responses do not imply an unknown starting balance or payment method", () => {
  const entry = walletHistoryDisplay({ ...transaction, type: "DirectGatewayPayment", balanceAfter: 0 });
  assert.equal(entry.before, "—");
  assert.equal(entry.after, "0 ₫");
  assert.equal(entry.delta, "—");
  assert.equal(entry.method, "—");
});

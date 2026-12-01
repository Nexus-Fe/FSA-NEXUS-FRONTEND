import assert from "node:assert/strict";
import test from "node:test";
import { buyerPageWidth } from "../src/lib/layout/buyer-page-width.ts";

test("pages about a purchase or the wallet share the narrow column", () => {
  for (const path of ["/buyer/cart", "/buyer/checkout", "/buyer/payment/result", "/buyer/orders", "/buyer/orders/a/review", "/buyer/wallet/top-ups/a",
    "/buyer/refunds", "/buyer/auction-orders", "/buyer/auctions/a/payment", "/buyer/auctions/a/result", "/payments/success"]) {
    assert.equal(buyerPageWidth(path), "narrow", path);
  }
});

test("browsing pages use the full width", () => {
  for (const path of ["/", "/catalog", "/shops/a", "/auctions/a", "/buyer/auctions", "/buyer/deposits", "/buyer/notifications", "/buyer/ordersx", null]) {
    assert.equal(buyerPageWidth(path), "full", String(path));
  }
});

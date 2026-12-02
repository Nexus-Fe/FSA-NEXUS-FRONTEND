import assert from "node:assert/strict";
import test from "node:test";
import { buyerPageWidth } from "../src/lib/layout/buyer-page-width.ts";

test("focused checkout and detail flows share the narrow column", () => {
  for (const path of ["/buyer/cart", "/buyer/checkout", "/buyer/payment/result", "/buyer/orders/a", "/buyer/orders/a/review", "/buyer/wallet/top-ups/a",
    "/buyer/wallet/top-up", "/buyer/auctions/a/payment", "/buyer/auctions/a/result", "/payments/success"]) {
    assert.equal(buyerPageWidth(path), "narrow", path);
  }
});

test("buyer overviews and browsing pages share the standard frame", () => {
  for (const path of ["/", "/catalog", "/shops", "/shops/a", "/auctions/a", "/buyer/auctions", "/buyer/deposits", "/buyer/notifications",
    "/buyer/orders", "/buyer/orders/", "/buyer/wallet", "/buyer/auction-orders", "/buyer/refunds", "/buyer/ordersx", null]) {
    assert.equal(buyerPageWidth(path), "full", String(path));
  }
});

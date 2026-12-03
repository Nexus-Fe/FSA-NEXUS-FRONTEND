import assert from "node:assert/strict";
import test from "node:test";
import { groupCartItemsByShop } from "../src/features/commerce/cart-display.ts";

test("cart sorts products by name without changing the shop order from Commerce", () => {
  const items = [
    { id: "b1", sellerId: "b", productName: "Ví" },
    { id: "b2", sellerId: "b", productName: "áo" },
    { id: "a1", sellerId: "a", productName: "Áo 10" },
    { id: "a2", sellerId: "a", productName: "Áo 2" },
  ];

  const shops = groupCartItemsByShop(items);

  assert.deepEqual(shops.map(({ sellerId, items }) => [sellerId, items.map(({ id }) => id)]), [
    ["b", ["b2", "b1"]],
    ["a", ["a2", "a1"]],
  ]);
  assert.deepEqual(items.map(({ id }) => id), ["b1", "b2", "a1", "a2"]);
  assert.deepEqual(groupCartItemsByShop(items.slice(1)).map(({ sellerId }) => sellerId), ["b", "a"]);
});

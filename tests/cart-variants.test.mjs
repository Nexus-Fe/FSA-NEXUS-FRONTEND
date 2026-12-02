import assert from "node:assert/strict";
import test from "node:test";
import { getCartCatalogVariants, getSelectableCartVariants } from "../src/features/commerce/cart-variants.ts";

const variant = (variantId, overrides = {}) => ({
  variantId, status: "Active", price: 120000, weightGrams: 250, ...overrides,
});

test("cart keeps active non-default SKUs and hides unavailable catalog variants", () => {
  const detail = {
    saleType: "Regular",
    status: "Active",
    variants: [
      variant("default", { isActive: true }),
      variant("alternative", { isActive: false }),
      variant("inactive", { status: "Inactive" }),
      variant("hidden", { status: "Hidden" }),
      variant("locked", { status: "Locked" }),
      variant("without-price", { price: null }),
      variant("without-weight", { weightGrams: 0 }),
    ],
  };
  assert.deepEqual(getCartCatalogVariants(detail).map(({ variantId }) => variantId), ["default", "alternative"]);
  assert.deepEqual(getCartCatalogVariants({ ...detail, status: "Locked" }), []);
});

test("cart hides missing and insufficient stock, including the quantity already in the cart", () => {
  const variants = ["current", "enough", "short", "sold-out", "unknown", "merge"].map((id) => variant(id));
  const item = { skuId: "current", quantity: 2 };
  const cartQuantities = new Map([["current", 2], ["merge", 3]]);
  const stock = { current: 2, enough: 2, short: 1, "sold-out": 0, merge: 4 };
  const selectableIds = (balances) => getSelectableCartVariants(variants, item, cartQuantities, balances).map(({ variantId }) => variantId);

  assert.deepEqual(selectableIds(null), []);
  assert.deepEqual(selectableIds(stock), ["current", "enough"]);
  assert.deepEqual(selectableIds({ ...stock, current: 0, merge: 5 }), ["enough", "merge"]);
});

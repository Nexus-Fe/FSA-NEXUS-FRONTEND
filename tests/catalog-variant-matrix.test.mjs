import assert from "node:assert/strict";
import test from "node:test";
import { generateVariantCombinations, sharedVariantDimensions, variantCombinationKey, variantValues } from "../src/features/catalog/variant-matrix.ts";

test("color and material generate four distinct SKU combinations", () => {
  const rows = generateVariantCombinations([
    { name: "Màu sắc", values: ["Trắng", "Đen"] },
    { name: "Chất liệu", values: ["Cotton", "Linen"] },
  ]);
  assert.deepEqual(rows.map((row) => row.map(({ attrValue }) => attrValue)), [
    ["Trắng", "Cotton"], ["Trắng", "Linen"], ["Đen", "Cotton"], ["Đen", "Linen"],
  ]);
  assert.equal(new Set(rows.map(variantCombinationKey)).size, 4);
  assert.equal(variantCombinationKey(rows[0]), variantCombinationKey([
    { attrName: "Material", attrValue: "cotton" },
    { attrName: "Color", attrValue: "trắng" },
  ]));
});

test("buyer's size choices for a color use only persisted combinations", () => {
  const variants = generateVariantCombinations([
    { name: "Màu sắc", values: ["Trắng", "Đen"] },
    { name: "Kích cỡ", values: ["M", "L", "XL"] },
  ]).filter(([color, size]) => color.attrValue !== "Đen" || size.attrValue !== "M")
    .map((attributes) => ({ attributes }));

  assert.deepEqual(sharedVariantDimensions(variants).map(({ name }) => name), ["Màu sắc", "Kích cỡ"]);
  const sizes = (color) => variants.filter((variant) => variantValues(variant, "color").includes(color))
    .flatMap((variant) => variantValues(variant, "size"));
  assert.deepEqual(sizes("Trắng"), ["M", "L", "XL"]);
  assert.deepEqual(sizes("Đen"), ["L", "XL"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import { expandNewSkuSizes, variantAttribute, variantSizesForColor } from "../src/features/catalog/variant-options.ts";

test("a shirt with three white sizes and two black sizes yields five SKUs and color-specific choices", () => {
  const variants = [
    {
      skuCode: "AO-TRANG", name: "Áo trắng", isActive: true, price: 100_000,
      attributes: [
        { attrName: "Màu sắc", attrValue: "Trắng" },
        { attrName: "Kích cỡ", attrValue: "S, M" },
        { attrName: "Size", attrValue: "L" },
        { attrName: "Chất liệu", attrValue: "Cotton" },
      ],
    },
    {
      skuCode: "AO-DEN", name: "Áo đen", isActive: false, price: 120_000,
      attributes: [
        { attrName: "Color", attrValue: "Đen" },
        { attrName: "Kích cỡ", attrValue: "M, L, m" },
      ],
    },
  ].flatMap(expandNewSkuSizes);

  assert.deepEqual(variantSizesForColor(variants, "Trắng"), ["S", "M", "L"]);
  assert.deepEqual(variantSizesForColor(variants, "Đen"), ["M", "L"]);
  assert.equal(variants.length, 5);
  assert.equal(variants.filter((variant) => variant.isActive).length, 1);
  assert.deepEqual(variants.map((variant) => variant.skuCode), ["AO-TRANG", undefined, undefined, "AO-DEN", undefined]);
  assert.equal(variantAttribute(variants[2], "size"), "L");
  assert.equal(variants[2].price, 100_000);
  assert.ok(variants[2].attributes.some(({ attrValue }) => attrValue === "Cotton"));
});

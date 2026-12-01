import assert from "node:assert/strict";
import test from "node:test";
import { orderedImages } from "../src/features/catalog/product-images.ts";
import { compareSizes, variantSizesForColor } from "../src/features/catalog/variant-options.ts";

test("shows every picture of a product, the main one first", () => {
  const images = [
    { url: "b.jpg", isActive: false, sortOrder: 1 },
    { url: "c.jpg", isActive: false, sortOrder: 2 },
    { url: "a.jpg", isActive: true, sortOrder: 0 },
  ];
  assert.deepEqual(orderedImages(images).map((image) => image.url), ["a.jpg", "b.jpg", "c.jpg"]);
  assert.deepEqual(orderedImages([{ url: " " }, { url: "d.jpg" }]).map((image) => image.url), ["d.jpg"]);
  assert.deepEqual(orderedImages(undefined), []);
});

test("keeps sizes in the same order for every colour", () => {
  const sku = (color, size) => ({ attributes: [{ attrName: "Màu sắc", attrValue: color }, { attrName: "Kích cỡ", attrValue: size }] });
  const variants = [sku("Be", "L"), sku("Đen", "S"), sku("Đen", "M"), sku("Đen", "L"), sku("Be", "S"), sku("Be", "M"), sku("Đen", "XL"), sku("Be", "XL")];
  assert.deepEqual(variantSizesForColor(variants, "Be"), ["S", "M", "L", "XL"]);
  assert.deepEqual(variantSizesForColor(variants, "Đen"), ["S", "M", "L", "XL"]);
});

test("orders letter, shoe and capacity sizes", () => {
  assert.deepEqual(["2XL", "XS", "XL", "M"].sort(compareSizes), ["XS", "M", "XL", "2XL"]);
  assert.deepEqual(["42", "38", "40.5", "40"].sort(compareSizes), ["38", "40", "40.5", "42"]);
  assert.deepEqual(["256GB", "64GB", "128GB"].sort(compareSizes), ["64GB", "128GB", "256GB"]);
});

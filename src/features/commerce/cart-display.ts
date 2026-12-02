import type { CartItem } from "./types";

const productNames = new Intl.Collator("vi-VN", { sensitivity: "base", numeric: true });

export function groupCartItemsByShop(items: readonly CartItem[]) {
  // Commerce supplies the shop order. Sort only the products inside each shop.
  const shops = new Map<string, CartItem[]>();

  for (const item of items) {
    const sellerId = item.sellerId || "Gian hàng";
    const products = shops.get(sellerId);
    if (products) products.push(item);
    else shops.set(sellerId, [item]);
  }

  return [...shops].map(([sellerId, products]) => ({
    sellerId,
    items: products.sort((a, b) => productNames.compare(a.productName, b.productName)),
  }));
}

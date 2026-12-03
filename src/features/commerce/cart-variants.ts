import type { VariantAttribute } from "@/features/catalog/variant-matrix";
import type { CartItem } from "./types";

export type CartProductVariant = {
  variantId: string;
  name?: string;
  skuCode?: string;
  price?: number | null;
  status: string;
  weightGrams?: number | null;
  primaryImageUrl?: string | null;
  images?: Array<{ url: string; isActive?: boolean }>;
  attributes?: VariantAttribute[];
};

export type CartProductDetail = {
  status: string;
  saleType: string;
  primaryImageUrl?: string | null;
  images?: Array<{ url: string; isActive?: boolean }>;
  variants?: CartProductVariant[];
};

export function getCartCatalogVariants(detail: CartProductDetail | null): CartProductVariant[] {
  if (detail?.status?.toUpperCase() !== "ACTIVE" || detail.saleType?.toUpperCase() !== "REGULAR") return [];
  // Catalog excludes deleted variants. Its isActive flag identifies the default SKU.
  return (detail.variants ?? []).filter((variant) =>
    variant.status?.toUpperCase() === "ACTIVE" &&
    typeof variant.price === "number" && variant.price > 0 &&
    (variant.weightGrams ?? 0) > 0);
}

export function getSelectableCartVariants(
  variants: CartProductVariant[],
  item: CartItem,
  quantityBySku: ReadonlyMap<string, number>,
  stock: Record<string, number> | null,
): CartProductVariant[] {
  return variants.filter((variant) => {
    const existingQuantity = variant.variantId === item.skuId ? 0 : quantityBySku.get(variant.variantId) ?? 0;
    const resultingQuantity = Math.min(99, item.quantity + existingQuantity);
    return (stock?.[variant.variantId] ?? 0) >= resultingQuantity;
  });
}

type VariantAttribute = { attrName: string; attrValue: string };
type VariantWithAttributes = { attributes?: VariantAttribute[] };

function isAttribute(attribute: VariantAttribute, kind: "color" | "size"): boolean {
  const name = (attribute.attrName ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return (kind === "color" ? ["color", "colour", "mau", "mau sac"] : ["size", "co", "kich co"]).includes(name);
}

export function isVariantChoiceAttribute(attribute: VariantAttribute): boolean {
  return isAttribute(attribute, "color") || isAttribute(attribute, "size");
}

export function variantAttribute(variant: VariantWithAttributes, kind: "color" | "size"): string {
  return variant.attributes?.find((attribute) => isAttribute(attribute, kind))?.attrValue?.trim() ?? "";
}

const LETTER_SIZES = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL"];
const SIZE_ALIASES: Record<string, string> = { "2XS": "XXS", "3XS": "XXXS", "2XL": "XXL", "3XL": "XXXL" };

function letterRank(size: string): number {
  const key = size.trim().toUpperCase();
  return LETTER_SIZES.indexOf(SIZE_ALIASES[key] ?? key);
}

/** Smallest first: letter sizes in clothing order, then everything else by its numbers ("38" before "40", "64GB" before "128GB"). */
export function compareSizes(a: string, b: string): number {
  const left = letterRank(a);
  const right = letterRank(b);
  if (left >= 0 && right >= 0) return left - right;
  if (left >= 0 || right >= 0) return left >= 0 ? -1 : 1;
  return a.localeCompare(b, "vi", { numeric: true, sensitivity: "base" });
}

/** The sizes offered for a colour. The order never depends on the order the SKUs arrive in, so buttons stay in place. */
export function variantSizesForColor(variants: VariantWithAttributes[], color: string): string[] {
  return [...new Set(variants
    .filter((variant) => !color || variantAttribute(variant, "color") === color)
    .map((variant) => variantAttribute(variant, "size"))
    .filter(Boolean))].sort(compareSizes);
}

type DraftSku = {
  skuCode?: string;
  name: string;
  isActive: boolean;
  attributes: VariantAttribute[];
};

export function expandNewSkuSizes<T extends DraftSku>(variant: T): T[] {
  const sizeAttributes = variant.attributes.filter((attribute) => isAttribute(attribute, "size"));
  const firstSize = sizeAttributes[0];
  if (!firstSize) return [variant];

  const sizes = new Map<string, string>();
  for (const { attrValue } of sizeAttributes) {
    for (const rawSize of attrValue.split(/[,;\n|]/)) {
      const size = rawSize.trim();
      if (size && !sizes.has(size.toLowerCase())) sizes.set(size.toLowerCase(), size);
    }
  }
  const uniqueSizes = [...sizes.values()];
  if (uniqueSizes.length === 0) throw new Error(`SKU "${variant.name}" chưa có kích cỡ hợp lệ.`);
  if (uniqueSizes.length === 1 && sizeAttributes.length === 1 && firstSize.attrValue === uniqueSizes[0]) {
    return [variant];
  }

  return uniqueSizes.map((size, index) => ({
    ...variant,
    name: uniqueSizes.length > 1 ? `${variant.name} - ${size}` : variant.name,
    skuCode: index === 0 ? variant.skuCode : undefined,
    isActive: index === 0 && variant.isActive,
    attributes: [
      ...variant.attributes.filter((attribute) => !isAttribute(attribute, "size")),
      { attrName: firstSize.attrName, attrValue: size },
    ],
  }));
}

export type VariantAttribute = { attrName: string; attrValue: string };
export type VariantWithAttributes = { attributes?: VariantAttribute[] };
export type VariantDimension = { name: string; values: string[] };

export function variantDimensionKey(name: string): string {
  const key = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ");
  if (["mau", "mau sac", "color", "colour"].includes(key)) return "color";
  if (["size", "co", "kich co"].includes(key)) return "size";
  if (["chat lieu", "material"].includes(key)) return "material";
  if (["dung luong", "capacity"].includes(key)) return "capacity";
  return key;
}

export function variantValues(variant: VariantWithAttributes, key: string): string[] {
  return [...new Set((variant.attributes ?? [])
    .filter(({ attrName }) => variantDimensionKey(attrName) === key)
    .map(({ attrValue }) => attrValue.trim())
    .filter(Boolean))];
}

export function sharedVariantDimensions(variants: VariantWithAttributes[]): VariantDimension[] {
  const names = new Map<string, string>();
  for (const { attrName } of variants[0]?.attributes ?? []) {
    const key = variantDimensionKey(attrName);
    if (key && !names.has(key)) names.set(key, attrName.trim());
  }

  const order = (key: string) => key === "color" ? 0 : key === "size" ? 1 : 2;
  return [...names].sort(([a], [b]) => order(a) - order(b)).flatMap(([key, name]) => {
    const values = variants.map((variant) => variantValues(variant, key));
    return values.every((list) => list.length === 1) ? [{ name, values: [...new Set(values.flat())] }] : [];
  });
}

export function variantCombinationKey(attributes: VariantAttribute[]): string {
  return JSON.stringify(attributes.map(({ attrName, attrValue }) =>
    [variantDimensionKey(attrName), attrValue.trim().toLowerCase()]).sort(([a], [b]) => a.localeCompare(b)));
}

export function generateVariantCombinations(dimensions: VariantDimension[]): VariantAttribute[][] {
  if (!dimensions.length || dimensions.some(({ values }) => !values.length)) return [];
  return dimensions.reduce<VariantAttribute[][]>((rows, { name, values }) =>
    rows.flatMap((row) => values.map((value) => [...row, { attrName: name, attrValue: value }])), [[]]);
}

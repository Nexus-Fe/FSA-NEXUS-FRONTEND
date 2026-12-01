type OrderableImage = { url: string; isActive?: boolean; sortOrder?: number };

/**
 * Every picture of a product, the main one first. In the catalog `isActive` marks the main picture (setting one active clears the
 * others); it does not hide the rest, so filtering on it would leave a single picture.
 */
export function orderedImages<T extends OrderableImage>(images: T[] | null | undefined): T[] {
  return (Array.isArray(images) ? images : [])
    .filter((image) => image && typeof image.url === "string" && image.url.trim())
    .sort((a, b) => Number(b.isActive === true) - Number(a.isActive === true) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

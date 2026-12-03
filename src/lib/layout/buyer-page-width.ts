/**
 * Listings and overviews use the standard buyer frame. Focused purchase and
 * wallet flows use a narrower column that still includes the breadcrumb.
 */
export type BuyerPageWidth = "narrow" | "full";

const NARROW = [
  /^\/buyer\/(cart|checkout|payment)(\/|$)/,
  /^\/buyer\/(orders|wallet)\/[^/]+/,
  /^\/buyer\/auctions\/[^/]+\/(payment|result)(\/|$)/,
  /^\/payments(\/|$)/,
];

export function buyerPageWidth(pathname: string | null | undefined): BuyerPageWidth {
  return NARROW.some((pattern) => pattern.test(pathname ?? "")) ? "narrow" : "full";
}

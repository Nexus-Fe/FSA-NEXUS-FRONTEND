/**
 * Buyer pages come in two widths: "narrow" (a 1180px column) for pages about one purchase or the wallet,
 * "full" for pages people browse. The breadcrumb and the page share the column.
 */
export type BuyerPageWidth = "narrow" | "full";

const NARROW = [
  /^\/buyer\/(cart|checkout|payment|orders|wallet|refunds|auction-orders)(\/|$)/,
  /^\/buyer\/auctions\/[^/]+\/(payment|result)(\/|$)/,
  /^\/payments(\/|$)/,
];

export function buyerPageWidth(pathname: string | null | undefined): BuyerPageWidth {
  return NARROW.some((pattern) => pattern.test(pathname ?? "")) ? "narrow" : "full";
}

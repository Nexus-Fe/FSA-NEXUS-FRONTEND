import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import type { SubOrderFinancialBreakdown } from "@/features/seller/services/seller-orders.service";

type Page<T> = { items: T[]; pagination?: { totalPages: number }; totalPages?: number };
type RegularOrder = { subOrderId: string; subOrderNo: string; status: string; completedAt: string | null };
type AuctionOrder = { id: string; orderNo: string; auctionId: string; status: string; completedAt?: string | null };
type AuctionSession = { auctionId: string; status: string; scheduledEndAt: string };
type AuctionFinancial = { id: string; orderNo: string; auctionId: string; status: string; completedAt: string | null; winningAmount: number; platformFeeAmount: number; sellerReceiveAmount: number };
export type RevenueAmounts = { gross: number; productDiscount: number; shopDiscount: number; fee: number; net: number };
export type RevenueRow = RevenueAmounts & { id: string; label: string; source: "regular" | "auction"; completedAt: string };
export type RevenueReport = { rows: RevenueRow[]; sessions: AuctionSession[]; complete: boolean; problems: string[] };

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const MAX_DETAILS = 120;

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  return unwrap(await api.get<ApiResponse<T> | T>(path, { signal }));
}

async function allPages<T>(path: string, signal: AbortSignal): Promise<{ items: T[]; complete: boolean }> {
  const first = await get<Page<T>>(`${path}${path.includes("?") ? "&" : "?"}page=1&pageSize=${PAGE_SIZE}`, signal);
  const pages = Math.max(1, first.pagination?.totalPages ?? first.totalPages ?? 1);
  const items = [...(first.items ?? [])];
  for (let page = 2; page <= Math.min(pages, MAX_PAGES); page++) {
    const next = await get<Page<T>>(`${path}${path.includes("?") ? "&" : "?"}page=${page}&pageSize=${PAGE_SIZE}`, signal);
    items.push(...(next.items ?? []));
  }
  return { items, complete: pages <= MAX_PAGES };
}

async function details<T, R>(items: T[], read: (item: T) => Promise<R>, signal: AbortSignal): Promise<{ items: R[]; complete: boolean }> {
  const results: R[] = [];
  let complete = items.length <= MAX_DETAILS;
  for (let offset = 0; offset < Math.min(items.length, MAX_DETAILS); offset += 6) {
    if (signal.aborted) throw signal.reason;
    const batch = await Promise.allSettled(items.slice(offset, offset + 6).map(read));
    for (const result of batch) {
      if (result.status === "fulfilled") results.push(result.value);
      else complete = false;
    }
  }
  return { items: results, complete };
}

const completed = (status: string) => status.toUpperCase() === "COMPLETED";
const money = (value: number) => Number.isFinite(value) ? value : 0;

export async function loadSellerRevenue(signal: AbortSignal): Promise<RevenueReport> {
  const [regular, auctions, sessions] = await Promise.all([
    allPages<RegularOrder>("/api/v1/sub-orders", signal),
    allPages<AuctionOrder>("/api/v1/auction-orders/seller", signal),
    allPages<AuctionSession>("/api/v1/seller/auctions", signal),
  ]);
  const [regularDetails, auctionDetails] = await Promise.all([
    details(regular.items.filter(item => completed(item.status)), item => get<SubOrderFinancialBreakdown>(`/api/v1/sub-orders/${encodeURIComponent(item.subOrderId)}/financial-breakdown`, signal), signal),
    details(auctions.items.filter(item => completed(item.status)), item => get<AuctionFinancial>(`/api/v1/auction-orders/${encodeURIComponent(item.id)}`, signal), signal),
  ]);
  const rows: RevenueRow[] = [
    ...regularDetails.items.filter(item => completed(item.status) && item.completedAt).map(item => ({
      id: item.subOrderId,
      label: item.subOrderNo,
      source: "regular" as const,
      completedAt: item.completedAt!,
      gross: money(item.itemsAmount),
      productDiscount: money(item.productDiscountAmount),
      shopDiscount: money(item.shopDiscountAmount),
      fee: money(item.platformFeeAmount),
      net: money(item.sellerReceiveAmount),
    })),
    ...auctionDetails.items.filter(item => completed(item.status) && item.completedAt).map(item => ({
      id: item.id,
      label: item.orderNo,
      source: "auction" as const,
      completedAt: item.completedAt!,
      gross: money(item.winningAmount),
      productDiscount: 0,
      shopDiscount: 0,
      fee: money(item.platformFeeAmount),
      net: money(item.sellerReceiveAmount),
    })),
  ];
  const complete = regular.complete && auctions.complete && sessions.complete && regularDetails.complete && auctionDetails.complete;
  return {
    rows,
    sessions: sessions.items,
    complete,
    problems: complete ? [] : ["Có đơn hoặc phiên chưa tải đủ. Số liệu bên dưới chỉ phản ánh các bản ghi đã tải; hãy thu hẹp kỳ hoặc thử lại."],
  };
}

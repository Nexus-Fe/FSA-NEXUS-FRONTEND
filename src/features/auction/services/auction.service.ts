import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { toVnDateBoundaryIso } from "@/lib/date-time";
import type { SellerAuctionPricing, BuyNowResponse, MyDepositItem, MyWatchlistItem, ReserveApprovalResponse, SellerReserveStatus, WatchState, AuctionDetail, AuctionResult, AuctionSaga, AuctionStatus, AuctionSummary, BidItem, BidRequest, CreateAuctionReportRequest, CreateAuctionReportResponse, CreateAuctionRequest, DepositRequirement, MyAuctionDeposit, MyAuctionReportItem, MyBidItem, MySecondChanceOffer, PagedData, PlaceBidResponse, UpdateAuctionRequest, WinnerOffer } from "../types";
import { parseAuctionList, parseMyDeposits, parseMyWatchlist } from "../contract";

const idPath = (id: string) => encodeURIComponent(id);
const envelope = <T>(data: T): ApiResponse<T> => ({ success: true, statusCode: 200, data });
const query = (page: number, pageSize: number, status?: AuctionStatus | "ALL") => `?page=${page}&pageSize=${pageSize}${status && status !== "ALL" ? `&status=${status}` : ""}`;
export type AuctionSettlementRow = { auctionId: string; productTitle: string; finalPriceAmount: number | null; settlementStatus: string; status: string; winnerId: string | null; orderId: string | null; paymentDeadlineAt: string | null; paidAt: string | null; determinedAt: string };
export type SellerAuctionPreflight = {
  sellerId: string;
  sellerScore: number;
  minReputationToCreate: number;
  missingReputationPoints: number;
  isReputationEligible: boolean;
  isApprovedSeller: boolean;
  reputationFailureReason: string | null;
};

async function auctionList(path: string, signal?: AbortSignal): Promise<ApiResponse<PagedData<AuctionSummary>>> {
  const response = await api.get<ApiResponse<unknown> | unknown>(path, { signal });
  return envelope(parseAuctionList(unwrap(response)));
}

export const auctionService = {
  list: (page = 1, pageSize = 20, status?: AuctionStatus | "ALL", signal?: AbortSignal,
    filters?: { keyword?: string; categoryIds?: string[]; sortBy?: string; minPrice?: string; maxPrice?: string; sellerId?: string }) => {
    const params = new URLSearchParams(query(page, pageSize, status));
    if (filters?.sellerId) params.set("sellerId", filters.sellerId);
    if (filters?.keyword) params.set("keyword", filters.keyword);
    if (filters?.sortBy) params.set("sortBy", filters.sortBy);
    if (filters?.minPrice) params.set("minPrice", filters.minPrice);
    if (filters?.maxPrice) params.set("maxPrice", filters.maxPrice);
    for (const id of filters?.categoryIds ?? []) params.append("categoryIds", id);
    return auctionList(`/api/v1/auctions?${params}`, signal);
  },
  listBySeller: async (sellerId: string, page = 1, pageSize = 30, status?: AuctionStatus | "ALL", signal?: AbortSignal) => {
    const encodedSellerId = encodeURIComponent(sellerId);
    const res = await auctionList(`/api/v1/auctions${query(page, pageSize, status)}&sellerId=${encodedSellerId}`, signal);
    const normalizedId = sellerId.trim().toLowerCase();
    return envelope({
      ...res.data,
      items: res.data.items.filter((item) => !item.sellerId || item.sellerId.trim().toLowerCase() === normalizedId),
    });
  },
  adminList: (page = 1, pageSize = 20, status?: AuctionStatus | "ALL", signal?: AbortSignal) => auctionList(`/api/v1/admin/auctions${query(page, pageSize, status)}`, signal),
  sellerList: (page = 1, status?: AuctionStatus | "ALL", signal?: AbortSignal, pageSize = 20) => auctionList(`/api/v1/seller/auctions${query(page, pageSize, status)}`, signal),
  detail: async (id: string, signal?: AbortSignal) => {
    const response = await api.getWithMetadata<ApiResponse<AuctionDetail> | AuctionDetail>(`/api/v1/auctions/${idPath(id)}`, { signal });
    const auction = unwrap(response.data);
    if (auction.auctionId?.toLowerCase() !== id.toLowerCase()) throw new Error("Thông tin phiên không khớp mã đã chọn. Hãy tải lại trang.");
    return { ...response, data: envelope(auction) };
  },
  bids: async (id: string, page = 1, signal?: AbortSignal, pageSize = 20) => envelope(unwrap(await api.get<ApiResponse<PagedData<BidItem>> | PagedData<BidItem>>(`/api/v1/auctions/${idPath(id)}/bids${query(page, pageSize)}`, { signal }))),
  allBids: async (id: string, signal?: AbortSignal): Promise<BidItem[]> => {
    const readPage = async (page: number) => unwrap(await api.get<ApiResponse<PagedData<BidItem>> | PagedData<BidItem>>(`/api/v1/auctions/${idPath(id)}/bids?page=${page}&pageSize=100`, { signal }));
    const first = await readPage(1);
    const byBidId = new Map(first.items.map((bid) => [bid.bidId, bid]));
    for (let firstPage = 2; firstPage <= first.pagination.totalPages; firstPage += 4) {
      const pages = await Promise.all(Array.from({ length: Math.min(4, first.pagination.totalPages - firstPage + 1) }, (_, index) => readPage(firstPage + index)));
      for (const page of pages) for (const bid of page.items) byBidId.set(bid.bidId, bid);
    }
    return [...byBidId.values()];
  },
  myBids: async (page = 1, signal?: AbortSignal, pageSize = 20) => envelope(unwrap(await api.get<ApiResponse<PagedData<MyBidItem>> | PagedData<MyBidItem>>(`/api/v1/me/bids${query(page, pageSize)}`, { signal }))),
  myOffers: async (page = 1, signal?: AbortSignal, pageSize = 20, status?: "Pending") => envelope(unwrap(await api.get<ApiResponse<PagedData<WinnerOffer>> | PagedData<WinnerOffer>>(
    `/api/v1/me/auction-offers${query(page, pageSize)}${status ? `&status=${status}` : ""}`, { signal },
  ))),
  settlements: async (page = 1, status = "", determinedFrom = "", signal?: AbortSignal, pageSize = 20) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (status) params.set("status", status);
    const determinedIso = toVnDateBoundaryIso(determinedFrom, false);
    if (determinedIso) params.set("determinedFrom", determinedIso);
    return unwrap(await api.get<ApiResponse<PagedData<AuctionSettlementRow>> | PagedData<AuctionSettlementRow>>(`/api/v1/auction-settlements?${params}`, { signal }));
  },
  depositRequirement: async (id: string, signal?: AbortSignal): Promise<DepositRequirement> => unwrap(await api.get<ApiResponse<DepositRequirement> | DepositRequirement>(`/api/v1/auctions/${idPath(id)}/deposit-requirement`, { signal })),
  myDeposit: async (id: string, signal?: AbortSignal): Promise<MyAuctionDeposit> => unwrap(await api.get<ApiResponse<MyAuctionDeposit> | MyAuctionDeposit>(`/api/v1/auctions/${idPath(id)}/deposits/me`, { signal })),
  createDeposit: async (id: string, acceptedPolicyVersion: number, acceptedDepositAmount: number, key: string) => unwrap(await api.post(`/api/v1/auctions/${idPath(id)}/deposits`, { acceptedPolicyVersion, acceptedDepositAmount }, { headers: { "Idempotency-Key": key } })),
  mySecondChance: async (id: string, signal?: AbortSignal): Promise<MySecondChanceOffer> => unwrap(await api.get<ApiResponse<MySecondChanceOffer> | MySecondChanceOffer>(`/api/v1/auctions/${idPath(id)}/second-chance/me`, { signal })),
  acceptOffer: (id: string, acceptedPrice: number, key: string) => api.post(`/api/v1/auctions/${idPath(id)}/second-chance/accept`, { acceptedPrice }, { headers: { "Idempotency-Key": key } }),
  declineOffer: (id: string, key: string) => api.post(`/api/v1/auctions/${idPath(id)}/second-chance/decline`, {}, { headers: { "Idempotency-Key": key } }),
  result: async (id: string, signal?: AbortSignal): Promise<ApiResponse<AuctionResult>> => {
    const result = unwrap(await api.get<ApiResponse<AuctionResult> | AuctionResult>(`/api/v1/auctions/${idPath(id)}/result`, { signal }));
    const hasWinner = ["AWAITING_WINNER_PAYMENT", "SECOND_CHANCE_OFFERED", "AWAITING_RUNNER_UP_PAYMENT", "WINNER_PAID_AWAITING_SELLER", "SETTLED"].includes(result.phase);
    return envelope({ ...result, hasWinner, winnerDisplayName: result.winner?.displayName ?? null, orderId: result.settlement?.orderId ?? null, paymentDeadlineAt: result.settlement?.paymentDeadlineAt ?? null, paidAt: null });
  },
  create: async (body: CreateAuctionRequest) => envelope(unwrap(await api.post<ApiResponse<{ auctionId: string }> | { auctionId: string }>("/api/v1/auctions", body))),
  update: async (id: string, body: UpdateAuctionRequest) => envelope(unwrap(await api.put<ApiResponse<{ auctionId: string }> | { auctionId: string }>(`/api/v1/auctions/${idPath(id)}`, body))),
  cancel: (id: string, reason?: string) => api.post(`/api/v1/auctions/${idPath(id)}/cancel`, reason ? { reason } : {}),
  recreate: async (id: string, body: Omit<CreateAuctionRequest, "skuId">) => envelope(unwrap(await api.post<ApiResponse<{ auctionId: string }> | { auctionId: string }>(`/api/v1/auctions/${idPath(id)}/recreate`, body))),
  placeBid: async (id: string, input: BidRequest, ifMatch: string, idempotencyKey = crypto.randomUUID()): Promise<PlaceBidResponse> => unwrap(await api.post<ApiResponse<PlaceBidResponse> | PlaceBidResponse>(`/api/v1/auctions/${idPath(id)}/bids`, input, { headers: { "If-Match": ifMatch, "Idempotency-Key": idempotencyKey } })),
  history: async (id: string, page = 1, signal?: AbortSignal, pageSize = 50) => envelope(unwrap(await api.get<ApiResponse<PagedData<{ historyId: string; changedAt: string; toStatus: string; reason: string | null }>> | PagedData<{ historyId: string; changedAt: string; toStatus: string; reason: string | null }>>(`/api/v1/auctions/${idPath(id)}/status-history?page=${page}&pageSize=${pageSize}`, { signal }))),
  saga: async (id: string, signal?: AbortSignal): Promise<ApiResponse<AuctionSaga>> => envelope(unwrap(await api.get<ApiResponse<AuctionSaga> | AuctionSaga>(`/api/v1/admin/auctions/${idPath(id)}/saga`, { signal }))),
  /** Locks the full goods price in the buyer's wallet. Needs an Idempotency-Key; If-Match carries the auction's rowVersion. */
  buyNow: async (id: string, idempotencyKey: string, ifMatch?: string): Promise<BuyNowResponse> =>
    unwrap(await api.post<ApiResponse<BuyNowResponse> | BuyNowResponse>(`/api/v1/auctions/${idPath(id)}/buy-now`, {}, { headers: { "Idempotency-Key": idempotencyKey, ...(ifMatch ? { "If-Match": ifMatch } : {}) } })),
  acceptBelowReserve: async (id: string): Promise<ReserveApprovalResponse> =>
    unwrap(await api.post<ApiResponse<ReserveApprovalResponse> | ReserveApprovalResponse>(`/api/v1/auctions/${idPath(id)}/reserve-approval/accept`, {})),
  declineBelowReserve: async (id: string, reason?: string): Promise<ReserveApprovalResponse> =>
    unwrap(await api.post<ApiResponse<ReserveApprovalResponse> | ReserveApprovalResponse>(`/api/v1/auctions/${idPath(id)}/reserve-approval/decline`, reason ? { reason } : {})),
  /** The prices the seller set on their own auction, including the secret reserve price. Needs the server to have this call (older servers answer 404). */
  sellerPricing: async (id: string, signal?: AbortSignal): Promise<SellerAuctionPricing> =>
    unwrap(await api.get<ApiResponse<SellerAuctionPricing> | SellerAuctionPricing>(`/api/v1/seller/auctions/${idPath(id)}/pricing`, { signal })),
  sellerReserveStatus: async (signal?: AbortSignal): Promise<SellerReserveStatus> =>
    unwrap(await api.get<ApiResponse<SellerReserveStatus> | SellerReserveStatus>("/api/v1/seller/reserve-status", { signal })),
  sellerPreflight: async (signal?: AbortSignal): Promise<SellerAuctionPreflight> =>
    unwrap(await api.get<ApiResponse<SellerAuctionPreflight> | SellerAuctionPreflight>("/api/v1/auctions/seller-preflight", { signal })),
  myDeposits: async (page = 1, status = "", signal?: AbortSignal, pageSize = 20) =>
    parseMyDeposits(unwrap(await api.get<ApiResponse<unknown> | unknown>(`/api/v1/me/deposits?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ""}`, { signal }))) as { items: MyDepositItem[]; pagination: PagedData<MyDepositItem>["pagination"] },
  myWatchlist: async (page = 1, signal?: AbortSignal, pageSize = 20) =>
    parseMyWatchlist(unwrap(await api.get<ApiResponse<unknown> | unknown>(`/api/v1/me/watchlist?page=${page}&pageSize=${pageSize}`, { signal }))) as { items: MyWatchlistItem[]; pagination: PagedData<MyWatchlistItem>["pagination"] },
  watch: async (id: string, notifyOnNewBid = true): Promise<WatchState> =>
    unwrap(await api.post<ApiResponse<WatchState> | WatchState>(`/api/v1/auctions/${idPath(id)}/watch`, { notifyOnNewBid })),
  unwatch: async (id: string): Promise<WatchState> =>
    unwrap(await api.delete<ApiResponse<WatchState> | WatchState>(`/api/v1/auctions/${idPath(id)}/watch`)),
  report: async (id: string, body: CreateAuctionReportRequest): Promise<CreateAuctionReportResponse> =>
    unwrap(await api.post<ApiResponse<CreateAuctionReportResponse> | CreateAuctionReportResponse>(`/api/v1/auctions/${idPath(id)}/reports`, body)),
  myReports: async (page = 1, pageSize = 20, signal?: AbortSignal): Promise<PagedData<MyAuctionReportItem>> =>
    unwrap(await api.get<ApiResponse<PagedData<MyAuctionReportItem>> | PagedData<MyAuctionReportItem>>(`/api/v1/me/auction-reports?page=${page}&pageSize=${pageSize}`, { signal })),
  forceCancel: (id: string, reason: string) => api.post(`/api/v1/admin/auctions/${idPath(id)}/force-cancel`, { reason }),
};

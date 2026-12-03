import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import type { AuctionDetail, PagedData } from "../types";

export type SellerAuctionOffer = {
  bidKey: string;
  status: string;
  amount: number;
  offeredAt: string;
  expiresAt: string;
  respondedAt: string | null;
  responseReason: string | null;
};

export type SellerAuctionWorkspace = {
  detail: AuctionDetail;
  reservePriceAmount: number | null;
  approvedAt: string | null;
  rejected?: boolean;
  secondChance: SellerAuctionOffer | null;
};

export type SellerAuctionParticipant = {
  rank: number;
  bidKey: string;
  displayName: string;
  highestAmount: number;
  bidCount: number;
  reputation: number | null;
  depositAmount: number | null;
  depositRate: number | null;
  depositStatus: string | null;
  depositPurpose: string | null;
};

export type SellerAuctionBid = {
  bidKey: string;
  displayName: string;
  amount: number;
  placedAt: string;
  isOutbid: boolean;
  isWinning: boolean;
  isInvalidated: boolean;
};

function read<T>(id: string, suffix: string, signal?: AbortSignal) {
  return api.get<ApiResponse<T> | T>(`/api/v1/seller/auctions/${encodeURIComponent(id)}${suffix}`, { signal }).then(unwrap);
}

function pageQuery(page: number, pageSize: number, bidderKey?: string) {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (bidderKey) query.set("bidderKey", bidderKey);
  return query;
}

export const sellerAuctionService = {
  detail: (id: string, signal?: AbortSignal) => read<SellerAuctionWorkspace>(id, "", signal),
  topBidder: (id: string, signal?: AbortSignal) => read<PagedData<SellerAuctionParticipant>>(id, "/participants?page=1&pageSize=1", signal),
  participants: (id: string, page: number, signal?: AbortSignal, bidderKey?: string, pageSize = 20) =>
    read<PagedData<SellerAuctionParticipant>>(id, `/participants?${pageQuery(page, bidderKey ? 1 : pageSize, bidderKey)}`, signal),
  bids: (id: string, page: number, oldestFirst: boolean, bidderKey?: string, signal?: AbortSignal, pageSize = 20) => {
    const query = pageQuery(page, pageSize, bidderKey);
    if (oldestFirst) query.set("oldestFirst", "true");
    return read<PagedData<SellerAuctionBid>>(id, `/bids?${query}`, signal);
  },
};

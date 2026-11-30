import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { fulfillmentService, type ShipmentTimeline } from "@/features/fulfillment";
import type { AdminSubOrderDetail } from "../services/admin-shipments.service";

type Envelope<T> = ApiResponse<T> | T;

export type PaginationMeta = {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export type PagedData<T> = {
  items: T[];
  pagination: PaginationMeta;
};

export type SubOrderLineItem = {
  id: string;
  productId: string;
  skuId: string;
  productNameSnapshot: string;
  skuCodeSnapshot?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  unitPriceAfterDiscount: number;
};

export type AdminSubOrderSummary = {
  subOrderId: string;
  subOrderNo: string;
  orderId: string;
  buyerId: string;
  sellerId: string;
  shopName?: string | null;
  status: string;
  paymentMethod: string;
  itemsAmount: number;
  shippingFeeAmount: number;
  totalAmount: number;
  sellerReceiveAmount: number;
  platformFeeAmount: number;
  platformFeePercent?: number | null;
  systemDiscountAmount: number;
  isEscrowSettled: boolean;
  itemCount: number;
  createdAt: string;
  sellerAcceptedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  carrierCode?: string | null;
  trackingCode?: string | null;
  labelPrintUrl?: string | null;
  shipmentPendingCreation?: boolean;
  items?: SubOrderLineItem[] | null;
};

export type AdminSubOrderRevenueSummary = {
  totalSubOrders: number;
  completedSubOrders: number;
  settledSubOrders: number;
  pendingSettlementSubOrders: number;
  totalItemsAmount: number;
  totalShippingFeeAmount: number;
  totalSellerReceiveAmount: number;
  totalPlatformFeeAmount: number;
  totalSystemDiscountAmount: number;
  netPlatformRevenueAmount: number;
  settledSellerWalletAmount?: number;
  platformVoucherBuyerCount?: number;
  platformVoucherUseCount?: number;
  platformVoucherDiscountAmount?: number;
};

export type PlatformRevenueTransaction = {
  transactionId: string;
  subOrderId?: string | null;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: string;
  note?: string | null;
  createdAt: string;
};

export type PlatformRevenueSummary = {
  systemWalletId?: string | null;
  systemUserId: string;
  currentBalance: number;
  allTimeCreditedAmount: number;
  filteredCreditedAmount: number;
  totalTransactions: number;
  transactions: PagedData<PlatformRevenueTransaction>;
};

export type SubOrderFinancialBreakdown = {
  subOrderId: string;
  subOrderNo: string;
  sellerId: string;
  buyerId: string;
  totalAmount: number;
  itemsAmount: number;
  productDiscountAmount: number;
  shopDiscountAmount: number;
  systemDiscountAmount: number;
  shippingFeeAmount: number;
  platformFeeAmount: number;
  sellerReceiveAmount: number;
  isEscrowSettled: boolean;
  status: string;
  paymentMethod: string;
  completedAt?: string | null;
  platformFeePercent?: number | null;
};

export type SubOrderRevenueFilter = {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  paymentMethod?: string;
  isEscrowSettled?: "" | "true" | "false";
  fromDate?: string;
  toDate?: string;
};

function toBoundaryIso(dateStr?: string, endOfDay = false): string | undefined {
  if (!dateStr) return undefined;
  const suffix = endOfDay ? "T23:59:59.999" : "T00:00:00.000";
  const parsed = new Date(`${dateStr}${suffix}`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function buildFilterQuery(filter: SubOrderRevenueFilter, includePagination: boolean): string {
  const qs = new URLSearchParams();
  if (includePagination) {
    qs.set("page", String(filter.page ?? 1));
    qs.set("pageSize", String(filter.pageSize ?? 20));
  }
  if (filter.search?.trim()) qs.set("search", filter.search.trim());
  if (filter.status) qs.set("status", filter.status);
  if (filter.paymentMethod) qs.set("paymentMethod", filter.paymentMethod);
  if (filter.isEscrowSettled === "true" || filter.isEscrowSettled === "false") {
    qs.set("isEscrowSettled", filter.isEscrowSettled);
  }
  const fromIso = toBoundaryIso(filter.fromDate, false);
  const toIso = toBoundaryIso(filter.toDate, true);
  if (fromIso) qs.set("fromDate", fromIso);
  if (toIso) qs.set("toDate", toIso);
  return qs.toString();
}

export const subOrderRevenueService = {
  async listSubOrders(
    filter: SubOrderRevenueFilter,
    signal?: AbortSignal,
  ): Promise<PagedData<AdminSubOrderSummary>> {
    const query = buildFilterQuery(filter, true);
    const data = unwrap(
      await api.get<Envelope<PagedData<AdminSubOrderSummary>>>(
        `/api/v1/admin/sub-orders?${query}`,
        { signal },
      ),
    );
    if (!data || !Array.isArray(data.items) || !data.pagination) {
      throw new Error("Dữ liệu danh sách SubOrder không đúng định dạng.");
    }
    return data;
  },

  async getRevenueSummary(
    filter: SubOrderRevenueFilter,
    signal?: AbortSignal,
  ): Promise<AdminSubOrderRevenueSummary> {
    const query = buildFilterQuery(filter, false);
    return unwrap(
      await api.get<Envelope<AdminSubOrderRevenueSummary>>(
        `/api/v1/admin/sub-orders/revenue-summary${query ? `?${query}` : ""}`,
        { signal },
      ),
    );
  },

  async getPlatformRevenue(
    params: { page?: number; pageSize?: number; fromDate?: string; toDate?: string; subOrderId?: string },
    signal?: AbortSignal,
  ): Promise<PlatformRevenueSummary> {
    const qs = new URLSearchParams();
    qs.set("page", String(params.page ?? 1));
    qs.set("pageSize", String(params.pageSize ?? 20));
    const fromIso = toBoundaryIso(params.fromDate, false);
    const toIso = toBoundaryIso(params.toDate, true);
    if (fromIso) qs.set("fromDate", fromIso);
    if (toIso) qs.set("toDate", toIso);
    if (params.subOrderId?.trim()) qs.set("subOrderId", params.subOrderId.trim());
    return unwrap(
      await api.get<Envelope<PlatformRevenueSummary>>(
        `/api/v1/admin/wallets/platform-revenue?${qs.toString()}`,
        { signal },
      ),
    );
  },

  async getSubOrderDetail(subOrderId: string, signal?: AbortSignal): Promise<AdminSubOrderDetail> {
    return unwrap(
      await api.get<Envelope<AdminSubOrderDetail>>(
        `/api/v1/sub-orders/${encodeURIComponent(subOrderId)}`,
        { signal },
      ),
    );
  },

  async getFinancialBreakdown(
    subOrderId: string,
    signal?: AbortSignal,
  ): Promise<SubOrderFinancialBreakdown> {
    return unwrap(
      await api.get<Envelope<SubOrderFinancialBreakdown>>(
        `/api/v1/sub-orders/${encodeURIComponent(subOrderId)}/financial-breakdown`,
        { signal },
      ),
    );
  },

  async getShipmentTimeline(subOrderId: string, signal?: AbortSignal): Promise<ShipmentTimeline> {
    return fulfillmentService.getSubOrderTimeline(subOrderId, signal);
  },
};

import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import type { Page } from "./ledger.service";

export type CashFlowBucket = "day" | "month" | "quarter" | "year";
export type CashFlowFilter = { fromDate: string; toDate: string; bucket: CashFlowBucket };
export type CashFlowAmounts = {
  buyerReceipts: number;
  sellerCredits: number;
  buyerRefunds: number;
  platformFees: number;
  simulatedShipping: number;
  voucherFunding: number;
  totalExpense: number;
  netPlatformRevenue: number;
};
export type CashFlowEntry = {
  id: string;
  kind: string;
  orderId?: string | null;
  subOrderId?: string | null;
  referenceId?: string | null;
  amount: number;
  balanceBefore?: number | null;
  balanceAfter?: number | null;
  escrowBefore?: number | null;
  escrowAfter?: number | null;
  sellerAmount: number;
  platformFee: number;
  shipping: number;
  voucher: number;
  occurredAt: string;
};
type OrderCashFlow = {
  orderEscrowBalance: number;
  platformWalletBalance?: number | null;
  totals: CashFlowAmounts;
  points: { period: string; amounts: CashFlowAmounts }[];
  entries: Page<CashFlowEntry>;
};
type ShippingExpenses = {
  heldForSellers: number;
  heldShipping: number;
  heldPlatformFees: number;
  heldVoucherFunding: number;
  total: number;
  codTotal: number;
  points: { period: string; amount: number; codAmount: number }[];
  entries: Page<{ orderId: string; subOrderId: string; subOrderNo: string; amount: number; occurredAt: string; isCod: boolean }>;
};

function query(filter: CashFlowFilter, page: number, pageSize: number) {
  const fromDate = new Date(`${filter.fromDate}T00:00:00+07:00`);
  const endOfLastDay = new Date(`${filter.toDate}T00:00:00+07:00`);
  const toDate = new Date(endOfLastDay.getTime() + 86_400_000);
  return new URLSearchParams({
    fromDate: fromDate.toISOString(), toDate: toDate.toISOString(), bucket: filter.bucket,
    page: String(page), pageSize: String(pageSize),
  });
}

export async function getOrderCashFlow(filter: CashFlowFilter, page: number, pageSize: number, signal: AbortSignal) {
  const url = `/api/v1/admin/wallets/ledger/cash-flow?${query(filter, page, pageSize)}`;
  return unwrap(await api.get<ApiResponse<OrderCashFlow> | OrderCashFlow>(url, { signal }));
}

export async function getShippingExpenses(filter: CashFlowFilter, page: number, pageSize: number, signal: AbortSignal) {
  const url = `/api/v1/admin/sub-orders/shipping-expenses?${query(filter, page, pageSize)}`;
  return unwrap(await api.get<ApiResponse<ShippingExpenses> | ShippingExpenses>(url, { signal }));
}

export async function getOrderSubOrders(orderId: string, signal: AbortSignal) {
  type Order = {
    orderNo: string;
    subOrders: {
      subOrderId: string; subOrderNo: string; itemsAmount: number; shippingFeeAmount: number;
      totalAmount: number; systemDiscountAmount: number; sellerReceiveAmount: number; platformFeeAmount: number;
    }[];
  };
  const url = `/api/v1/orders/${encodeURIComponent(orderId)}`;
  return unwrap(await api.get<ApiResponse<Order> | Order>(url, { signal }));
}

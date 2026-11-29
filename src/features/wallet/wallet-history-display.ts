import { formatMoney } from "@/lib/presentation";
import { transactionTypeLabel } from "./transaction-display";
import type { WalletTransaction } from "./types";

function formatSnapshot(value?: number | null): string {
  return typeof value === "number" && Number.isFinite(value) ? formatMoney(value) : "—";
}

export function walletHistoryDisplay(transaction: WalletTransaction) {
  const method = transaction.paymentMethod;
  const delta = transaction.balanceDelta;
  const hasDelta = typeof delta === "number" && Number.isFinite(delta);
  const purpose = transaction.type === "TopupStripe" || transaction.type === "TopupVnpay"
    ? "Nạp tiền vào ví"
    : transaction.type === "DirectGatewayPayment"
      ? "Thanh toán trực tiếp đơn hàng"
      : transactionTypeLabel(transaction.type);

  return {
    purpose,
    method: method === "Wallet" ? "Ví Nexus" : method === "Stripe" ? "Stripe" : method === "VnPay" ? "VNPay" : "—",
    amount: formatMoney(Math.abs(transaction.amount)),
    before: formatSnapshot(transaction.balanceBefore),
    after: formatSnapshot(transaction.balanceAfter),
    delta: hasDelta ? (delta > 0 ? "+" : delta < 0 ? "−" : "") + formatMoney(Math.abs(delta)) : "—",
    direction: hasDelta && delta !== 0 ? (delta > 0 ? "credit" : "debit") : null,
  };
}

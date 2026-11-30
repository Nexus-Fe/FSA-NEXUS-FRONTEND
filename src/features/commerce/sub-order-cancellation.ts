import { formatMoney } from "@/lib/presentation";

export type CancelSubOrderResponse = {
  subOrderId: string;
  status: string;
  cancelledAt: string;
  refundAmount: number;
  refundStatus?: string | null;
  refundTransactionId?: string | null;
  inventoryReleased: boolean;
  carrierShipmentCancelled: boolean;
};

export function describeSubOrderCancellation(
  result: CancelSubOrderResponse | null | undefined,
  shopName: string,
): string {
  const cancelled = `Đã hủy đơn hàng của ${shopName}.`;
  if (!result || result.refundAmount <= 0) {
    return cancelled;
  }

  const amount = formatMoney(result.refundAmount);
  if (result.refundStatus === "Completed" && result.refundTransactionId) {
    return `${cancelled} Số tiền ${amount} đã được hoàn vào Ví Nexus.`;
  }
  if (result.refundStatus === "Failed") {
    return `${cancelled} Chưa thể hoàn ${amount} vào Ví Nexus.`;
  }

  return `${cancelled} Khoản hoàn ${amount} vào Ví Nexus đang được xử lý.`;
}

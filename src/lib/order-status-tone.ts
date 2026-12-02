import { normalizeStatus } from "./status-labels";

export type OrderViewer = "buyer" | "seller";

const payment = new Set([
  "PENDING", "PENDINGPAYMENT", "AWAITINGPAYMENT", "PAYMENTPROCESSING", "PAID",
  "PENDINGCONFIRMATION", "AWAITINGCONFIRMATION", "AWAITINGSELLERAPPROVAL", "WAITINGSELLERCONFIRMATION",
]);

const preparing = new Set([
  "CONFIRMED", "SELLERACCEPTED", "PROCESSING", "AWAITINGSHIPMENT", "PENDINGSHIPMENT",
  "READYTOPICK", "PICKING", "PACKED",
]);

const shipping = new Set([
  "PICKED", "HANDEDOVER", "SHIPPING", "SHIPPED", "INTRANSIT", "OUTFORDELIVERY",
  "DELIVERING", "TRANSPORTING", "SORTING",
]);

const failures = new Set([
  "CANCELLED", "CANCELED", "SELLERREJECTED", "REJECTED", "DECLINED", "FAILED",
  "PAYMENTFAILED", "EXPIRED", "DELIVERYFAILED", "DELIVERYATTEMPTFAILED", "LOST", "DAMAGED",
  "REFUNDED", "RETURNING", "RETURNED",
]);

export function orderStatusTone(status: string | null | undefined, viewer: OrderViewer): "red" | "amber" | "violet" | "green" | "slate" {
  const key = normalizeStatus(status);
  if (failures.has(key)) return "red";
  if (key === "COMPLETED") return "green";
  if (payment.has(key)) return viewer === "seller" ? "amber" : "violet";
  if (preparing.has(key) || key === "DELIVERED") return viewer === "seller" ? "violet" : "amber";
  if (shipping.has(key)) return "violet";
  return "slate";
}

export const buyerOrderStatusTone = (status: string | null | undefined) => orderStatusTone(status, "buyer");

import { normalizeStatus } from "./status-labels";

export type OrderViewer = "buyer" | "seller" | "operations";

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
  if (payment.has(key)) return viewer === "buyer" ? "violet" : "amber";
  if (preparing.has(key) || key === "DELIVERED") return viewer === "buyer" ? "amber" : "violet";
  if (shipping.has(key)) return "violet";
  return "slate";
}

export const buyerOrderStatusTone = (status: string | null | undefined) => orderStatusTone(status, "buyer");


export const operationsOrderStatusTone = (status: string | null | undefined) => orderStatusTone(status, "operations");

export function refundWorkflowStatusTone(status: string | null | undefined): "green" | "red" | "amber" | "slate" {
  switch (normalizeStatus(status)) {
    case "COMPLETED":
    case "REFUNDED":
      return "green";
    case "REJECTED":
    case "FAILED":
      return "red";
    case "REQUESTED":
    case "PENDING":
    case "WALLETPENDING":
    case "MANUALPROCESSINGREQUIRED":
      return "amber";
    default:
      return "slate";
  }
}

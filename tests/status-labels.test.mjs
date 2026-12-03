import assert from "node:assert/strict";
import test from "node:test";
import {
  ORDER_STATUS, SUB_ORDER_STATUS, AUCTION_ORDER_STATUS, SHIPMENT_STATUS, REFUND_STATUS, REPORT_REFUND_STATUS, REPORT_STATUS, WITHDRAWAL_STATUS,
  WALLET_TRANSACTION_TYPE, SUBSIDY_BUDGET_STATUS, RECONCILIATION_FINDING_STATUS, REPUTATION_CHANGE_REASON, PENALTY_VIOLATION_TYPE,
  TRUST_LEVEL, SELLER_PROFILE_STATUS, AUCTION_REPORT_REASON, ROLE_LABELS, roleLabel, formatReputationNote,
  isKnownStatus, normalizeStatus, statusLabel,
} from "../src/lib/status-labels.ts";

test("spelling variants are the same key", () => {
  assert.equal(normalizeStatus("UnderReview"), normalizeStatus("UNDER_REVIEW"));
  assert.equal(normalizeStatus("[Returning]"), "RETURNING");
  assert.equal(statusLabel(REPORT_STATUS, "UNDER_REVIEW"), statusLabel(REPORT_STATUS, "UnderReview"));
});

test("User and Catalog report statuses read the same on one screen", () => {
  assert.equal(statusLabel(REPORT_STATUS, "UnderReview"), statusLabel(REPORT_STATUS, "Investigating"));
  assert.equal(statusLabel(REPORT_STATUS, "Rejected"), statusLabel(REPORT_STATUS, "Dismissed"));
  assert.equal(statusLabel(REPORT_STATUS, "Resolved"), "Đã xử lý");
});

test("shipment labels cover the failed-delivery and return steps and the bracketed timeline tokens", () => {
  for (const status of ["DeliveryFailed", "Returning", "Returned", "[Returning]", "[Returned]", "InTransit"]) {
    assert.ok(isKnownStatus(SHIPMENT_STATUS, status), status);
  }
  assert.match(statusLabel(SHIPMENT_STATUS, "[Returning]"), /hoàn/);
});

test("an order or sub-order table carries no shipment-only values", () => {
  for (const status of ["DeliveryFailed", "Returning", "Returned"]) {
    assert.equal(isKnownStatus(ORDER_STATUS, status), false, `order ${status}`);
    assert.equal(isKnownStatus(SUB_ORDER_STATUS, status), false, `sub-order ${status}`);
  }
});

test("withdrawal: Approved never reads as transferred; only Completed does; Cancelled exists", () => {
  assert.doesNotMatch(statusLabel(WITHDRAWAL_STATUS, "Approved"), /đã chuyển/i);
  assert.match(statusLabel(WITHDRAWAL_STATUS, "Approved"), /chờ chuyển khoản/);
  assert.equal(statusLabel(WITHDRAWAL_STATUS, "Completed"), "Đã chuyển tiền");
  assert.equal(statusLabel(WITHDRAWAL_STATUS, "Cancelled"), "Đã hủy");
});

test("every wallet transaction type of the back end has a label, so no raw code is shown", () => {
  const types = [
    "TopupVnpay", "PurchaseDebit", "RefundCredit", "EscrowCredit", "EscrowRelease", "WithdrawalDebit", "WithdrawalReversal", "PlatformFeeCredit",
    "AdjustmentCredit", "AdjustmentDebit", "DirectGatewayPayment", "TransferIn", "TransferOut", "TopupStripe", "AuctionHoldCapture",
    "AuctionForfeitCredit", "AuctionDepositRefund", "OrderPaymentAdjustmentDebit", "OrderPaymentAdjustmentRefund", "EscrowCancellationRefund",
    "PlatformSubsidyCredit",
  ];
  assert.equal(types.length, 21);
  for (const type of types) assert.ok(isKnownStatus(WALLET_TRANSACTION_TYPE, type), type);
});

test("the other tables cover their enums", () => {
  for (const s of ["PendingPayment", "PaymentProcessing", "Paid", "Cancelled", "Expired", "Completed", "Delivered"]) assert.ok(isKnownStatus(ORDER_STATUS, s), s);
  for (const s of ["PendingPayment", "Paid", "Confirmed", "SellerAccepted", "Shipping", "Shipped", "Delivered", "Completed", "Cancelled", "Refunded"]) assert.ok(isKnownStatus(SUB_ORDER_STATUS, s), s);
  for (const s of ["AwaitingPayment", "PendingPayment", "Paid", "Confirmed", "SellerAccepted", "Shipping", "Shipped", "Delivered", "Completed", "Cancelled", "Expired", "Refunded", "Returning", "Returned"]) assert.ok(isKnownStatus(AUCTION_ORDER_STATUS, s), s);
  for (const s of ["Requested", "WalletPending", "Completed", "Failed", "Rejected"]) assert.ok(isKnownStatus(REFUND_STATUS, s), s);
  for (const s of ["None", "Pending", "Refunded", "ManualProcessingRequired", "Failed"]) assert.ok(isKnownStatus(REPORT_REFUND_STATUS, s), s);
  for (const s of ["PendingApproval", "Active", "Closed"]) assert.ok(isKnownStatus(SUBSIDY_BUDGET_STATUS, s), s);
  for (const s of ["Open", "Investigating", "Resolved", "Accepted"]) assert.ok(isKnownStatus(RECONCILIATION_FINDING_STATUS, s), s);
  for (const s of ["PositiveReview", "NegativeReview", "OrderCompleted", "AuctionPaymentTimeout", "DisputeCompensation", "ManualAdjustment", "ViolationPenalty", "SellerCancellation", "ReportPenalty", "BuyerRefusedDelivery", "BuyerRefusalPenaltyRevoked"]) assert.ok(isKnownStatus(REPUTATION_CHANGE_REASON, s), s);
  for (const v of ["PaymentTimeout", "AuctionNonPayment", "CancellationWithoutReason", "Fraud", "Other"]) assert.ok(isKnownStatus(PENALTY_VIOLATION_TYPE, v), v);
});

test("a manual-processing refund is not shown as done", () => {
  assert.doesNotMatch(statusLabel(REPORT_REFUND_STATUS, "ManualProcessingRequired"), /đã hoàn/i);
});

test("an unknown value is shown as it arrived, an empty one as a dash, and isKnownStatus says which", () => {
  assert.equal(statusLabel(ORDER_STATUS, "SomethingNew"), "SomethingNew");
  assert.equal(isKnownStatus(ORDER_STATUS, "SomethingNew"), false);
  assert.equal(statusLabel(ORDER_STATUS, null), "—");
  assert.equal(statusLabel(ORDER_STATUS, ""), "—");
  assert.equal(isKnownStatus(ORDER_STATUS, undefined), false);
});

test("trust levels, seller profile statuses, auction report reasons and roles are translated", () => {
  for (const l of ["Untrusted", "Probation", "Standard", "Good", "Excellent", "Trusted", "Verified", "Premium"]) {
    assert.ok(isKnownStatus(TRUST_LEVEL, l), l);
  }
  for (const s of ["Pending", "PendingApproval", "Active", "Approved", "Rejected", "Suspended", "Inactive"]) {
    assert.ok(isKnownStatus(SELLER_PROFILE_STATUS, s), s);
  }
  for (const r of ["SuspectedShillBidding", "CounterfeitOrFake", "MisleadingInfo", "ExternalContact", "Other"]) {
    assert.ok(isKnownStatus(AUCTION_REPORT_REASON, r), r);
  }
  assert.equal(roleLabel("Buyer"), "Người mua");
  assert.equal(roleLabel("Seller"), "Người bán");
  assert.equal(roleLabel("SupportStaff"), "Nhân viên");
  assert.equal(roleLabel("Admin"), "Quản trị viên");
  assert.ok(isKnownStatus(ROLE_LABELS, "Account"));
});

test("legacy English and machine-encoded reputation notes are formatted in Vietnamese", () => {
  assert.equal(
    formatReputationNote("Reward for successfully completed sub-order SUB-20261202-7657DE.", "OrderCompleted"),
    "Cộng điểm hoàn tất đơn hàng SUB-20261202-7657DE.",
  );
  assert.equal(
    formatReputationNote("The buyer refused delivery of sub-order SUB-123 (carrier reason codes: none; table v1).", "BuyerRefusedDelivery"),
    "Người mua từ chối nhận hàng đơn SUB-123 (mã lý do vận chuyển: không có; bảng v1).",
  );
  assert.equal(
    formatReputationNote("Automated penalty for uncollected package returned to seller.", "ViolationPenalty"),
    "Tự động trừ điểm do không nhận hàng và đơn bị hoàn trả về người bán.",
  );
  assert.equal(
    formatReputationNote("Auction non-payment violation (AuctionNonPayment, streak 2).", "AuctionPaymentTimeout"),
    "Vi phạm không thanh toán đấu giá (Bỏ cọc đấu giá, chuỗi vi phạm 2).",
  );
  assert.equal(
    formatReputationNote("Violated community image standards.", "ReportPenalty"),
    "Vi phạm tiêu chuẩn hình ảnh cộng đồng.",
  );
  assert.equal(
    formatReputationNote("Peer review (5 stars)", "PositiveReview"),
    "Đánh giá giao dịch (5 sao).",
  );
  assert.equal(
    formatReputationNote("ProductReview|status=Published|rating=5|pol=pos", "PositiveReview"),
    "Đánh giá sản phẩm (5 sao).",
  );
  assert.equal(
    formatReputationNote(null, "OrderCompleted"),
    "Hoàn tất đơn hàng",
  );
  assert.equal(
    formatReputationNote("Điều chỉnh thủ công do lỗi hệ thống", "ManualAdjustment"),
    "Điều chỉnh thủ công do lỗi hệ thống",
  );
});

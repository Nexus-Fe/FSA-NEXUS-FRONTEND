import assert from "node:assert/strict";
import { test } from "node:test";
import { operationsOrderStatusTone, orderStatusTone, refundWorkflowStatusTone } from "../src/lib/order-status-tone.ts";

test("Buyer and Seller apply distinct colors to payment, confirmation and dispatch", () => {
  for (const status of ["PendingPayment", "PaymentProcessing", "Paid", "pending_confirmation"]) {
    assert.equal(orderStatusTone(status, "buyer"), "violet");
    assert.equal(orderStatusTone(status, "seller"), "amber");
  }
  for (const status of ["Confirmed", "SellerAccepted", "ReadyToPick", "Packed", "Delivered"]) {
    assert.equal(orderStatusTone(status, "buyer"), "amber");
    assert.equal(orderStatusTone(status, "seller"), "violet");
  }
});

test("both roles distinguish goods in transit, failure, and confirmed receipt", () => {
  for (const role of ["buyer", "seller"]) {
    for (const status of ["Shipping", "Shipped", "HandedOver", "InTransit"]) {
      assert.equal(orderStatusTone(status, role), "violet");
    }
    for (const status of ["Cancelled", "SELLER_REJECTED", "PaymentFailed", "Expired", "DeliveryFailed", "[Returning]", "Returned", "Refunded"]) {
      assert.equal(orderStatusTone(status, role), "red");
    }
    assert.equal(orderStatusTone("Completed", role), "green");
    assert.equal(orderStatusTone(undefined, role), "slate");
  }
});


test("Staff and Admin distinguish waiting, shipment, failure and completed orders", () => {
  assert.equal(operationsOrderStatusTone("Paid"), "amber");
  assert.equal(operationsOrderStatusTone("AwaitingSellerApproval"), "amber");
  assert.equal(operationsOrderStatusTone("ReadyToPick"), "violet");
  assert.equal(operationsOrderStatusTone("InTransit"), "violet");
  assert.equal(operationsOrderStatusTone("Delivered"), "violet");
  assert.equal(operationsOrderStatusTone("SellerRejected"), "red");
  assert.equal(operationsOrderStatusTone("Completed"), "green");
});

test("a completed refund workflow is green and the refunded order is red", () => {
  assert.equal(refundWorkflowStatusTone("Refunded"), "green");
  assert.equal(operationsOrderStatusTone("Refunded"), "red");
  assert.equal(refundWorkflowStatusTone("WalletPending"), "amber");
  assert.equal(refundWorkflowStatusTone("ManualProcessingRequired"), "amber");
  assert.equal(refundWorkflowStatusTone("Failed"), "red");
});

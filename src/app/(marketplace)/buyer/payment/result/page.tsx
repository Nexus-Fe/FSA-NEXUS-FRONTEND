"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Card } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { api, ApiError, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { formatMoney } from "@/lib/presentation";
import { describeBuyerOrderStatus, paymentMethodDisplayLabel } from "@/features/commerce/order-rules";
import { notifyNotificationsChanged } from "@/features/notification";
import { walletService } from "@/features/wallet/services/wallet.service";
import { auctionOrderService } from "@/features/auction/services/auction-order.service";
import { WalletTopUpReturn } from "@/features/wallet/WalletTopUpFlow";

type SubOrderSummary = {
  subOrderId: string;
  subOrderNo: string;
  paymentMethod?: string | null;
  contactPhone?: string | null;
  shippingAddress?: {
    receiverName?: string | null;
    street?: string | null;
    ward?: string | null;
    district?: string | null;
    province?: string | null;
  } | null;
};

type PaymentOrder = {
  id?: string;
  orderId?: string;
  orderNo?: string;
  status: string;
  totalAmount: number;
  paymentDeadlineAt?: string;
  subOrders?: SubOrderSummary[];
};

function validHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

function PaymentResultContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const checkout = searchParams.get("checkout") ?? "";

  const payment = useApiResource(
    orderId ? `direct-payment-status:${orderId}` : null,
    (signal) => walletService.directPaymentStatus(orderId, signal),
  );
  const order = useApiResource(
    orderId ? `payment-result-order:${orderId}` : null,
    async (signal) =>
      unwrap(await api.get<ApiResponse<PaymentOrder> | PaymentOrder>(`/api/v1/orders/${encodeURIComponent(orderId)}`, { signal })),
  );

  const regularOrderMissing = order.error instanceof ApiError && order.error.status === 404;
  const auctionOrder = useApiResource(
    orderId && regularOrderMissing ? `stripe-return-auction:${orderId}` : null,
    (signal) => auctionOrderService.detail(orderId, signal),
  );
  const auctionId = auctionOrder.data?.auctionId;
  useEffect(() => {
    if (!auctionId) return;
    const base = ROUTES.buyer.auctionPayment(auctionId);
    const suffix = checkout ? `?checkout=${encodeURIComponent(checkout)}` : "";
    router.replace(`${base}${suffix}`);
  }, [auctionId, checkout, router]);

  const [checks, setChecks] = useState(0);
  const [repaying, setRepaying] = useState(false);
  const [repayError, setRepayError] = useState("");
  const notifiedOrderRef = useRef<string | null>(null);
  const syncedOrderRef = useRef<string | null>(null);

  const paymentStatus = (payment.data?.status ?? "").trim().toUpperCase();
  const orderStatus = (order.data?.status ?? "").replace(/[^a-z]/gi, "").toUpperCase();
  const isPaymentSuccess = paymentStatus === "SUCCESS" || orderStatus === "PAID";
  const isPaymentPending = !isPaymentSuccess && (paymentStatus === "PENDING" || (!paymentStatus && !payment.error && payment.loading));
  const isPaymentFailed = !isPaymentSuccess && !isPaymentPending && (
    paymentStatus === "FAILED" ||
    paymentStatus === "CANCELLED" ||
    paymentStatus === "EXPIRED" ||
    checkout === "cancel"
  );

  const { loading: paymentLoading, error: paymentError, reload: reloadPayment } = payment;
  const { reload: reloadOrder } = order;

  // Poll payment gateway status briefly when Stripe return arrives before webhook commits.
  useEffect(() => {
    if (!orderId || checkout === "cancel" || isPaymentSuccess || isPaymentFailed) return;
    if (paymentStatus !== "PENDING" || paymentLoading || paymentError || checks >= 8) return;
    const timer = window.setTimeout(() => {
      setChecks((v) => v + 1);
      reloadPayment();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [orderId, checkout, isPaymentSuccess, isPaymentFailed, paymentStatus, paymentLoading, paymentError, checks, reloadPayment]);

  // If Wallet reports Success while Commerce order is still PendingPayment, trigger one sync via /pay and reload order.
  useEffect(() => {
    if (!orderId || !order.data || paymentStatus !== "SUCCESS") return;
    if (orderStatus === "PAID" || syncedOrderRef.current === orderId) return;
    syncedOrderRef.current = orderId;
    void api.post(`/api/v1/orders/${encodeURIComponent(orderId)}/pay`).then(() => {
      reloadOrder();
    }).catch(() => {
      reloadOrder();
    });
  }, [orderId, order.data, paymentStatus, orderStatus, reloadOrder]);

  useEffect(() => {
    if (orderId && isPaymentSuccess && notifiedOrderRef.current !== orderId) {
      notifiedOrderRef.current = orderId;
      notifyNotificationsChanged(true);
    }
  }, [orderId, isPaymentSuccess]);

  if (!orderId) return <WalletTopUpReturn />;
  if (auctionId || (regularOrderMissing && auctionOrder.loading)) {
    return <LoadingState rows={3} label="Đang mở đơn đấu giá…" />;
  }

  async function handleRetryPayment() {
    if (repaying || !orderId) return;
    setRepaying(true);
    setRepayError("");
    try {
      const res = unwrap(
        await api.post<ApiResponse<{ status?: string; paymentUrl?: string | null }> | { status?: string; paymentUrl?: string | null }>(
          `/api/v1/orders/${encodeURIComponent(orderId)}/pay`,
        ),
      );
      if (res?.paymentUrl && validHttpsUrl(res.paymentUrl)) {
        window.location.assign(res.paymentUrl);
        return;
      }
      reloadPayment();
      reloadOrder();
      setRepaying(false);
    } catch (cause) {
      setRepayError(formatError(describeError(cause, { operation: "write" })));
      setRepaying(false);
    }
  }

  const firstSub = order.data?.subOrders?.[0];
  const addr = firstSub?.shippingAddress;
  const fullAddress = addr
    ? [addr.street, addr.ward, addr.district, addr.province].filter(Boolean).join(", ")
    : "";
  const displayAmount = payment.data?.amount ?? order.data?.totalAmount ?? 0;

  return (
    <>
      <nav className="checkout-breadcrumb" aria-label="Đường dẫn">
        <Link href={ROUTES.home}>Trang chủ</Link>
        <span aria-hidden="true">›</span>
        <Link href={ROUTES.buyer.cart}>Giỏ hàng</Link>
        <span aria-hidden="true">›</span>
        <span>Giao hàng &amp; thanh toán</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Kết quả thanh toán</span>
      </nav>
      <ol className="checkout-progress" aria-label="Tiến trình đặt hàng">
        <li className="is-complete"><span aria-hidden="true">✓</span>Giỏ hàng</li>
        <li className="is-complete"><span aria-hidden="true">✓</span>Giao hàng &amp; thanh toán</li>
        <li className="is-current" aria-current="step">
          <span aria-hidden="true">{isPaymentSuccess ? "✓" : isPaymentFailed ? "!" : "…"}</span>
          Xác nhận
        </li>
      </ol>

      <Card className="card-pad checkout-success-card">
        {payment.loading && !payment.data && !order.data ? (
          <LoadingState rows={4} label="Đang kiểm tra trạng thái thanh toán từ cổng Stripe…" />
        ) : isPaymentSuccess ? (
          <>
            <div className="checkout-success-badge" aria-hidden="true">✓</div>
            <h1>Thanh toán thành công</h1>
            <p className="checkout-success-lead">
              Giao dịch qua <strong>Stripe (Thẻ quốc tế)</strong> đã được xác nhận với số tiền{" "}
              <strong>{formatMoney(displayAmount)}</strong>. Đơn hàng của bạn đã được chuyển đến người bán để chuẩn bị giao hàng.
            </p>
          </>
        ) : isPaymentFailed ? (
          <>
            <div
              className="checkout-success-badge"
              style={{ background: "#fef2f2", borderColor: "#fecaca", color: "#b91c1c" }}
              aria-hidden="true"
            >
              !
            </div>
            <h1 style={{ color: "#b91c1c" }}>
              {checkout === "cancel" ? "Bạn đã hủy thanh toán" : "Thanh toán chưa hoàn tất"}
            </h1>
            <p className="checkout-success-lead">
              {checkout === "cancel"
                ? "Bạn đã rời trang thanh toán Stripe trước khi hoàn tất giao dịch. Bạn có thể thanh toán lại ngay bên dưới trước khi đơn hàng hết hạn."
                : "Giao dịch thanh toán chưa thành công hoặc phiên thanh toán đã hết hạn. Vui lòng kiểm tra trạng thái hoặc thử thanh toán lại."}
            </p>
          </>
        ) : (
          <>
            <div
              className="checkout-success-badge"
              style={{ background: "#fffbeb", borderColor: "#fde68a", color: "#b45309" }}
              aria-hidden="true"
            >
              …
            </div>
            <h1 style={{ color: "#b45309" }}>Đang xác nhận thanh toán</h1>
            <p className="checkout-success-lead">
              Hệ thống đang đối chiếu kết quả thanh toán từ Stripe cho đơn hàng của bạn. Vui lòng đợi trong giây lát hoặc nhấn kiểm tra lại.
            </p>
          </>
        )}

        {payment.error && !isPaymentSuccess && (
          <ErrorState title="Chưa kiểm tra được trạng thái thanh toán" cause={payment.error} onRetry={reloadPayment} />
        )}

        {(payment.data || order.data) && (
          <div className="checkout-success-details">
            <div className="info-row">
              <span>Mã đơn hàng</span>
              <strong>{order.data?.orderNo ?? orderId}</strong>
            </div>
            <div className="info-row">
              <span>Phương thức thanh toán</span>
              <strong>{paymentMethodDisplayLabel(firstSub?.paymentMethod ?? "Stripe")}</strong>
            </div>
            <div className="info-row">
              <span>Tổng tiền thanh toán</span>
              <strong style={{ color: isPaymentSuccess ? "var(--primary-hover)" : "var(--ink)" }}>
                {formatMoney(displayAmount)}
              </strong>
            </div>
            {payment.data?.transactionId && (
              <div className="info-row">
                <span>Mã giao dịch ví</span>
                <strong className="mono">{payment.data.transactionId}</strong>
              </div>
            )}
            {payment.data?.gatewayTransactionNo && (
              <div className="info-row">
                <span>Mã tham chiếu Stripe</span>
                <strong className="mono">{payment.data.gatewayTransactionNo}</strong>
              </div>
            )}
            <div className="info-row">
              <span>Trạng thái thanh toán</span>
              <Badge tone={isPaymentSuccess ? "green" : isPaymentFailed ? "red" : "amber"}>
                {isPaymentSuccess
                  ? "Thành công"
                  : paymentStatus === "CANCELLED"
                    ? "Đã hủy"
                    : paymentStatus === "EXPIRED"
                      ? "Hết hạn"
                      : paymentStatus === "FAILED"
                        ? "Thất bại"
                        : "Đang chờ xác nhận"}
              </Badge>
            </div>
            {order.data?.status && (
              <div className="info-row">
                <span>Trạng thái đơn hàng</span>
                <Badge tone={orderStatus === "PAID" ? "green" : orderStatus === "CANCELLED" ? "red" : "amber"}>
                  {describeBuyerOrderStatus(order.data.status, firstSub?.paymentMethod)}
                </Badge>
              </div>
            )}
            {firstSub?.shippingAddress?.receiverName && (
              <div className="info-row">
                <span>Người nhận</span>
                <strong>{firstSub.shippingAddress.receiverName} · {firstSub.contactPhone || "—"}</strong>
              </div>
            )}
            {fullAddress && (
              <div className="info-row">
                <span>Địa chỉ giao hàng</span>
                <strong>{fullAddress}</strong>
              </div>
            )}
          </div>
        )}

        {repayError && (
          <p className="notice" role="alert" style={{ marginTop: 16 }}>
            {repayError}
          </p>
        )}

        <div className="action-row" style={{ marginTop: 22 }}>
          <Link className="button button-primary" href={ROUTES.buyer.order(orderId)}>
            Xem chi tiết đơn mua
          </Link>
          {!isPaymentSuccess && orderStatus !== "CANCELLED" && (
            <button
              className="button button-secondary"
              type="button"
              disabled={repaying}
              onClick={() => void handleRetryPayment()}
            >
              {repaying ? "Đang mở Stripe…" : "Thanh toán lại qua Stripe"}
            </button>
          )}
          {!isPaymentSuccess && (
            <button
              className="button button-secondary"
              type="button"
              disabled={payment.loading || order.loading}
              onClick={() => {
                setChecks(0);
                syncedOrderRef.current = null;
                reloadPayment();
                reloadOrder();
              }}
            >
              Kiểm tra lại trạng thái
            </button>
          )}
          <Link className="button button-secondary" href={ROUTES.buyer.orders}>
            Danh sách đơn mua
          </Link>
          {isPaymentSuccess && (
            <Link className="button button-secondary" href={ROUTES.catalog.index}>
              Tiếp tục mua sắm
            </Link>
          )}
        </div>
      </Card>
    </>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense fallback={<LoadingState rows={4} label="Đang tải kết quả thanh toán…" />}>
      <PaymentResultContent />
    </Suspense>
  );
}

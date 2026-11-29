"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ROUTES } from "@/constants/routes";
import { api, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { notifyNotificationsChanged } from "@/features/notification";
import { WalletTopUpReturn } from "@/features/wallet/WalletTopUpFlow";

type PaymentOrder = { id: string; status: string; totalAmount: number; paymentDeadlineAt: string };

function PaymentResultContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const checkout = searchParams.get("checkout") ?? "";
  const order = useApiResource(orderId ? `/api/v1/orders/${orderId}` : null, async () => {
    const response = await api.get<ApiResponse<PaymentOrder> | PaymentOrder>(`/api/v1/orders/${encodeURIComponent(orderId)}`);
    return "data" in response ? response.data : response;
  });
  const status = (order.data?.status ?? "").replace(/[^a-z]/gi, "").toUpperCase();
  const notifiedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (orderId && status === "PAID" && notifiedOrderRef.current !== orderId) {
      notifiedOrderRef.current = orderId;
      notifyNotificationsChanged(true);
    }
  }, [orderId, status]);
  if (!orderId) return <WalletTopUpReturn />;
  return <main className="card card-pad">
    <h1>Kết quả thanh toán</h1>
    {checkout === "cancel" && status !== "PAID" ? (
      <p>Bạn đã hủy phiên thanh toán trên Stripe. Bạn có thể mở chi tiết đơn hàng để thanh toán lại trước khi hết hạn.</p>
    ) : order.loading ? <p>Đang kiểm tra trạng thái đơn hàng…</p> : order.error ? <p role="alert">{order.error.message}</p> : status === "PAID" ? <p>Thanh toán đã được xác nhận cho đơn hàng {orderId}.</p> : <p>Hệ thống đang chờ xác nhận thanh toán từ Stripe. Trạng thái hiện tại: {order.data?.status ?? "Chưa rõ"}.</p>}
    {orderId && <button className="button button-secondary" type="button" disabled={order.loading} onClick={() => order.reload()}>Kiểm tra lại trạng thái</button>}
    {orderId && <Link href={ROUTES.buyer.order(orderId)}>Xem chi tiết đơn hàng</Link>}
  </main>;
}

export default function PaymentResultPage() {
  return <Suspense fallback={<p>Đang kiểm tra đơn hàng…</p>}><PaymentResultContent /></Suspense>;
}

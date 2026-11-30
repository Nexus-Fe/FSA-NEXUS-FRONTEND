import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ROUTES } from "@/constants/routes";

async function RedirectToResult({ searchParams }: { searchParams: Promise<{ kind?: string; transactionId?: string; orderId?: string }> }) {
  const { kind, transactionId, orderId } = await searchParams;
  if (kind === "direct" || orderId) {
    return redirect(`${ROUTES.buyer.paymentResult}?checkout=return${orderId ? `&orderId=${encodeURIComponent(orderId)}` : ""}`);
  }
  return redirect(`${ROUTES.buyer.topUpResult}?checkout=return${transactionId ? `&transactionId=${encodeURIComponent(transactionId)}` : ""}`);
}

export default function PaymentSuccessPage({ searchParams }: { searchParams: Promise<{ kind?: string; transactionId?: string; orderId?: string }> }) {
  return <Suspense fallback={<p>Đang mở kết quả thanh toán…</p>}><RedirectToResult searchParams={searchParams} /></Suspense>;
}

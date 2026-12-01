"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import "./AuctionOrderPayment.css";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { Badge, ButtonLink, Card, TruncatedText } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { ROUTES } from "@/constants/routes";
import { notifyNotificationsChanged } from "@/features/notification";
import { auctionOrderService } from "./services/auction-order.service";
import { clearApiResourceCache, useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { walletService } from "@/features/wallet/services/wallet.service";
import { GhnLocationSelect } from "@/features/shipping/GhnLocationSelect";
import { EMPTY_GHN_SELECTION, formatAddressLine, ghnWriteBlock, type GhnCheck, type GhnSelection } from "@/features/shipping/ghn-address";
import { SavedAddressPicker } from "@/features/profile/SavedAddressPicker";
import { toGhnSelection } from "@/features/profile/address-rules";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { fulfillmentService, OrderProgressStepper, ShipmentTimelineList, TrackingCodeBar } from "@/features/fulfillment";
import { PartnerReviewCard } from "@/features/reviews/PartnerReviewCard";
import { ProductReviewCard } from "@/features/reviews/ProductReviewCard";
import { semanticStatusTone } from "@/lib/status-labels";
import { auctionOrderStatusLabel } from "./AuctionResultExtras";
import {
  describeAuctionOrderAmounts,
  parseSavedAuctionShipping,
  validateAuctionShipping,
  type AuctionShippingErrors,
  type AuctionShippingFormValues,
} from "./auction-payment-view";

const initialAddress: AuctionShippingFormValues = { fullName: "", phoneNumber: "", addressLine: "" };
const writeFailure = (cause: unknown) => formatError(describeError(cause, { operation: "write" }));

function formatDeadline(value: string | null | undefined): string {
  if (!value) return "Chưa có dữ liệu";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Chưa có dữ liệu";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

function CountdownInline({ end }: { end: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const endMs = Date.parse(end);
  if (!Number.isFinite(endMs)) return <span>Đang cập nhật…</span>;
  const remaining = Math.max(0, endMs - now);
  if (remaining <= 0) return <time dateTime={end}>Đã hết giờ</time>;
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor(remaining / 60000) % 60;
  const seconds = Math.floor(remaining / 1000) % 60;
  return (
    <time dateTime={end}>
      {hours > 0 ? `${hours} giờ ${minutes} phút ${seconds} giây` : `${minutes} phút ${seconds} giây`}
    </time>
  );
}

export function AuctionOrderPayment({
  orderId,
  auctionId,
  deadlinePassed,
  paymentDeadlineAt,
  onOrderChanged,
}: {
  orderId: string;
  auctionId?: string;
  deadlinePassed: boolean;
  paymentDeadlineAt?: string | null;
  onOrderChanged?: () => void;
}) {
  const { showToast } = useToast();
  const order = useApiResource(`auction-order:${orderId}`, (signal) => auctionOrderService.detail(orderId, signal));
  const [shipping, setShipping] = useState<AuctionShippingFormValues>(initialAddress);
  const [ghn, setGhn] = useState<GhnSelection>(EMPTY_GHN_SELECTION);
  const [ghnCheck, setGhnCheck] = useState<GhnCheck>({ state: "empty" });
  const [selectedAddress, setSelectedAddress] = useState("");
  const [addressPickerKey, setAddressPickerKey] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<AuctionShippingErrors>({});
  const [editingShipping, setEditingShipping] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<"Wallet" | "Stripe">("Wallet");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmReceipt, setConfirmReceipt] = useState(false);
  const [confirmedReceiptOrderId, setConfirmedReceiptOrderId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const checkoutReturnParam = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("checkout")?.toLowerCase() ?? "";
  }, []);

  const status = order.data?.status.replace(/[^a-z]/gi, "").toUpperCase();
  const isClosed = ["CANCELLED", "CANCELED", "EXPIRED", "REFUNDED"].includes(status ?? "");
  const payable = status === "PENDINGPAYMENT" && !deadlinePassed;
  const canTrack = ["CONFIRMED", "SELLERACCEPTED", "SHIPPING", "SHIPPED", "DELIVERED", "COMPLETED", "RETURNING", "RETURNED"].includes(status ?? "");
  const showStepper = status === "PAID" || canTrack || isClosed;

  const timeline = useApiResource(
    canTrack ? `buyer-auction-order-timeline:${orderId}` : null,
    (signal) => fulfillmentService.getAuctionOrderTimeline(orderId, signal),
  );
  const effectiveTrackingCode = order.data?.trackingCode ?? timeline.data?.trackingCode ?? null;
  const effectiveCarrierCode = order.data?.carrierCode ?? timeline.data?.carrierCode ?? null;

  const wallet = useApiResource(payable ? `auction-order-wallet:${orderId}` : null, (signal) => walletService.getBalance(signal));
  const availableBalance = wallet.data?.availableBalance ?? wallet.data?.balance;
  const stripeStarted = order.data?.paymentMethod?.toUpperCase() === "STRIPE";
  const activeMethod: "Wallet" | "Stripe" = stripeStarted ? "Stripe" : selectedMethod;
  const insufficientWallet = Boolean(
    payable &&
    order.data?.totalAmount != null &&
    availableBalance !== undefined &&
    availableBalance < order.data.totalAmount,
  );

  const savedShipping = useMemo(
    () => parseSavedAuctionShipping(order.data?.shippingAddress, order.data?.contactPhone),
    [order.data?.shippingAddress, order.data?.contactPhone],
  );
  const hasSavedShipping = Boolean(order.data && order.data.totalAmount !== null && savedShipping);
  const showShippingForm = Boolean(payable && (!hasSavedShipping || editingShipping));

  const { reload: reloadOrder, loading: orderLoading } = order;
  useEffect(() => {
    if (!stripeStarted || status !== "PENDINGPAYMENT" || orderLoading || busy) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reloadOrder();
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [stripeStarted, status, orderLoading, busy, reloadOrder]);

  function openShippingEditor() {
    if (savedShipping) {
      setShipping(savedShipping.form);
      if (savedShipping.ghn.provinceId) setGhn(savedShipping.ghn);
    }
    setFieldErrors({});
    setError("");
    setSuccess("");
    setEditingShipping(true);
  }

  async function saveShipping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const found = validateAuctionShipping(shipping, ghn);
    setFieldErrors(found);
    if (Object.keys(found).length > 0) {
      const orderKeys: Array<keyof AuctionShippingErrors> = ["fullName", "phoneNumber", "addressLine", "province", "district", "ward"];
      const firstKey = orderKeys.find((key) => Boolean(found[key]));
      if (firstKey) {
        event.currentTarget.querySelector<HTMLElement>(`[name="${firstKey}"]`)?.focus();
      }
      setError("Vui lòng kiểm tra lại họ tên, số điện thoại, địa chỉ và chọn đủ tỉnh, quận, phường.");
      return;
    }

    const locationBlock = ghnWriteBlock(ghnCheck);
    if (locationBlock) {
      setError(locationBlock);
      return;
    }

    setBusy(true);
    try {
      await auctionOrderService.submitShipping(orderId, {
        fullName: shipping.fullName.trim(),
        phoneNumber: shipping.phoneNumber.trim(),
        addressLine: shipping.addressLine.trim(),
        provinceName: ghn.provinceName,
        districtName: ghn.districtName,
        wardName: ghn.wardName,
        provinceId: ghn.provinceId as number,
        ghnDistrictId: ghn.districtId as number,
        ghnWardCode: ghn.wardCode,
      });
      setEditingShipping(false);
      setSuccess("Đã lưu địa chỉ và cập nhật phí giao hàng GHN.");
      showToast("Đã cập nhật địa chỉ và phí giao hàng.", "success");
      order.reload();
      onOrderChanged?.();
    } catch (cause) {
      setError(writeFailure(cause));
    } finally {
      setBusy(false);
    }
  }

  async function pay(method: "Wallet" | "Stripe") {
    if (busy || !payable || order.data?.totalAmount === null || order.data?.totalAmount === undefined) return;
    if (editingShipping) {
      setError("Vui lòng lưu địa chỉ giao hàng mới trước khi thanh toán.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await auctionOrderService.pay(orderId, method);
      if (result.paymentUrl) {
        const checkoutUrl = new URL(result.paymentUrl);
        if (checkoutUrl.protocol !== "https:") throw new Error("Invalid checkout URL");
        window.location.assign(checkoutUrl);
        return;
      }
      if (result.status.toUpperCase() === "PAID") {
        setSuccess("Thanh toán đơn đấu giá thành công.");
        showToast("Thanh toán đơn đấu giá thành công.", "success");
        notifyNotificationsChanged(true);
      }
      order.reload();
      onOrderChanged?.();
    } catch (cause) {
      setError(writeFailure(cause));
      order.reload();
      onOrderChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function declineOrder() {
    if (cancelling || busy || !payable) return;
    setCancelling(true);
    setError("");
    setSuccess("");
    try {
      await auctionOrderService.cancel(orderId, "Buyer declined auction purchase before payment.");
      setConfirmCancel(false);
      setSuccess("Đã hủy đơn. Hệ thống sẽ cập nhật quyền mua theo quy định phiên.");
      showToast("Đã hủy đơn hàng đấu giá.", "info");
      order.reload();
      onOrderChanged?.();
    } catch (cause) {
      setError(writeFailure(cause));
    } finally {
      setCancelling(false);
    }
  }

  async function receive() {
    if (busy || !["SHIPPED", "DELIVERED"].includes(status ?? "")) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await auctionOrderService.confirmReceipt(orderId);
      setConfirmedReceiptOrderId(orderId);
      clearApiResourceCache();
      setSuccess("Đã xác nhận nhận hàng.");
      showToast("Đã xác nhận nhận hàng thành công.", "success");
      setConfirmReceipt(false);
      order.reload();
      onOrderChanged?.();
    } catch (cause) {
      setError(writeFailure(cause));
    } finally {
      setBusy(false);
    }
  }

  if (order.loading && !order.data) {
    return (
      <section className="auction-checkout-shell" aria-label="Thanh toán đơn đấu giá">
        <Card className="card-pad">
          <p>Đang tải đơn đấu giá…</p>
        </Card>
      </section>
    );
  }

  if (order.error && !order.data) {
    return (
      <section className="auction-checkout-shell" aria-label="Thanh toán đơn đấu giá">
        <div role="alert" className="notice">
          {formatError(describeError(order.error, { operation: "read" }))}{" "}
          <button type="button" className="button button-secondary button-small" onClick={order.reload}>
            Tải lại
          </button>
        </div>
      </section>
    );
  }

  if (!order.data) return null;

  const data = order.data;
  const amounts = describeAuctionOrderAmounts(data);
  const effectiveDeadline = paymentDeadlineAt ?? data.paymentDeadlineAt;
  const effectiveAuctionId = auctionId ?? data.auctionId;
  const productThumb = resolveImageUrl(data.imageUrl ?? null);
  const canPayNow = Boolean(payable && amounts.hasTotalAmount && !editingShipping && !busy && !cancelling);
  const isWalletDisabled = stripeStarted || (amounts.hasTotalAmount && insufficientWallet);
  const isStripeDisabled = amounts.hasTotalAmount && data.totalAmount === 0;

  if (payable) {
    return (
      <section className="auction-checkout-shell" aria-label="Thanh toán đơn đấu giá">
        <nav className="checkout-breadcrumb" aria-label="Đường dẫn">
          <Link href={ROUTES.buyer.auctionOrders}>Đơn đấu giá</Link>
          <span aria-hidden="true">›</span>
          <Link href={ROUTES.buyer.auctionResult(effectiveAuctionId)}>Kết quả phiên</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Giao hàng &amp; thanh toán</span>
        </nav>

        <ol className="checkout-progress" aria-label="Tiến trình thanh toán đơn đấu giá">
          <li className="is-complete">
            <span aria-hidden="true">✓</span>
            {amounts.isBuyNow ? "Mua ngay & khóa tiền hàng" : "Thắng đấu giá"}
          </li>
          <li className="is-current" aria-current="step">
            <span aria-hidden="true">2</span>
            Giao hàng &amp; thanh toán
          </li>
          <li>
            <span aria-hidden="true">3</span>
            Xác nhận đơn
          </li>
        </ol>

        {checkoutReturnParam === "cancel" && stripeStarted && (
          <div className="notice" role="status">
            Bạn đã rời trang thanh toán Stripe trước khi hoàn tất giao dịch. Bạn vẫn có thể tiếp tục thanh toán qua Stripe bên dưới trước hạn.
          </div>
        )}
        {checkoutReturnParam === "return" && stripeStarted && (
          <div className="notice" role="status">
            Đang đối chiếu kết quả thanh toán từ Stripe cho đơn {data.orderNo}. Trạng thái sẽ tự động cập nhật sau vài giây.
          </div>
        )}

        <div className="checkout-layout">
          <div className="checkout-main">
            <div className="auction-checkout-section-head">
              <div>
                <h2>1. Địa chỉ nhận hàng</h2>
                <p>
                  {amounts.isBuyNow
                    ? "Tiền hàng đã được giữ trong ví. Nhập địa chỉ để tính phí giao hàng GHN."
                    : "Nhập địa chỉ giao hàng để hệ thống tính phí vận chuyển GHN và chốt số tiền thanh toán."}
                </p>
              </div>
              <Badge tone={semanticStatusTone(data.status)}>{auctionOrderStatusLabel(data.status)}</Badge>
            </div>

            {hasSavedShipping && !editingShipping && savedShipping && (
              <div className="checkout-address-review">
                <div>
                  <span>Liên hệ</span>
                  <strong>{[savedShipping.form.fullName, savedShipping.form.phoneNumber].filter(Boolean).join(" · ") || "—"}</strong>
                </div>
                <div>
                  <span>Giao tới</span>
                  <strong>{savedShipping.formattedLine}</strong>
                </div>
                {!stripeStarted ? (
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={busy || cancelling}
                    onClick={openShippingEditor}
                  >
                    Sửa địa chỉ
                  </button>
                ) : (
                  <small style={{ color: "var(--muted)" }}>Đã khóa địa chỉ khi mở Stripe</small>
                )}
              </div>
            )}

            {showShippingForm && (
              <form className="checkout-form" onSubmit={(event) => void saveShipping(event)} noValidate>
                <SavedAddressPicker
                  key={addressPickerKey}
                  disabled={busy || cancelling}
                  autoSelectDefault={addressPickerKey === 0 && !hasSavedShipping && !shipping.fullName && !shipping.addressLine}
                  onPick={(saved) => {
                    setShipping({ fullName: saved.recipientName, phoneNumber: saved.phone, addressLine: saved.addressLine });
                    setGhn(toGhnSelection(saved));
                    setFieldErrors({});
                    setSelectedAddress(saved.recipientName);
                    setError("");
                  }}
                />
                {selectedAddress && (
                  <div className="auction-checkout-picked">
                    <p role="status">Đang dùng địa chỉ đã lưu của <strong>{selectedAddress}</strong>.</p>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      disabled={busy || cancelling}
                      onClick={() => {
                        setShipping(initialAddress);
                        setGhn(EMPTY_GHN_SELECTION);
                        setFieldErrors({});
                        setSelectedAddress("");
                        setAddressPickerKey((key) => key + 1);
                      }}
                    >
                      Nhập địa chỉ khác
                    </button>
                  </div>
                )}

                <div className="checkout-contact-row">
                  <label className="field-wrap">
                    <span>Họ tên người nhận <abbr className="checkout-required" title="Bắt buộc">*</abbr></span>
                    <input
                      className="field"
                      name="fullName"
                      required
                      disabled={busy || cancelling}
                      value={shipping.fullName}
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      placeholder="Ví dụ: Nguyễn Văn A"
                      onChange={(event) => {
                        const value = event.target.value;
                        setShipping((prev) => ({ ...prev, fullName: value }));
                        setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                      }}
                    />
                    {fieldErrors.fullName && <small className="checkout-field-error" role="alert">{fieldErrors.fullName}</small>}
                  </label>
                  <label className="field-wrap">
                    <span>Số điện thoại <abbr className="checkout-required" title="Bắt buộc">*</abbr></span>
                    <input
                      className="field"
                      name="phoneNumber"
                      type="tel"
                      inputMode="tel"
                      required
                      disabled={busy || cancelling}
                      value={shipping.phoneNumber}
                      aria-invalid={Boolean(fieldErrors.phoneNumber)}
                      placeholder="Ví dụ: 0901234567"
                      onChange={(event) => {
                        const value = event.target.value;
                        setShipping((prev) => ({ ...prev, phoneNumber: value }));
                        setFieldErrors((prev) => ({ ...prev, phoneNumber: undefined }));
                      }}
                    />
                    {fieldErrors.phoneNumber && <small className="checkout-field-error" role="alert">{fieldErrors.phoneNumber}</small>}
                  </label>
                </div>

                <label className="field-wrap">
                  <span>Địa chỉ cụ thể <abbr className="checkout-required" title="Bắt buộc">*</abbr></span>
                  <input
                    className="field"
                    name="addressLine"
                    required
                    disabled={busy || cancelling}
                    value={shipping.addressLine}
                    aria-invalid={Boolean(fieldErrors.addressLine)}
                    placeholder="Số nhà, tên đường"
                    onChange={(event) => {
                      const value = event.target.value;
                      setShipping((prev) => ({ ...prev, addressLine: value }));
                      setFieldErrors((prev) => ({ ...prev, addressLine: undefined }));
                    }}
                  />
                  {fieldErrors.addressLine && <small className="checkout-field-error" role="alert">{fieldErrors.addressLine}</small>}
                </label>

                <GhnLocationSelect
                  value={ghn}
                  errors={fieldErrors}
                  disabled={busy || cancelling}
                  onCheck={setGhnCheck}
                  onChange={(next) => {
                    setGhn(next);
                    setFieldErrors((prev) => ({ ...prev, province: undefined, district: undefined, ward: undefined }));
                    setError("");
                  }}
                />

                <div className="checkout-form-footer">
                  {editingShipping ? (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busy || cancelling}
                      onClick={() => {
                        setEditingShipping(false);
                        setFieldErrors({});
                        setError("");
                      }}
                    >
                      Hủy chỉnh sửa
                    </button>
                  ) : (
                    <span className="status-note" style={{ margin: 0 }}>
                      {ghn.wardCode ? `Giao tới: ${formatAddressLine(shipping.addressLine || "…", ghn)}` : "Chọn đủ tỉnh, quận, phường để tính phí GHN."}
                    </span>
                  )}
                  <button className="button button-primary" type="submit" disabled={busy || cancelling}>
                    {busy ? "Đang tính phí GHN…" : editingShipping ? "Cập nhật địa chỉ & tính lại phí" : "Lưu địa chỉ và tính phí"}
                  </button>
                </div>
              </form>
            )}

            <div className="auction-checkout-divider" />

            <div className="auction-checkout-section-head">
              <div>
                <h2>2. Phương thức thanh toán</h2>
                <p>
                  {stripeStarted
                    ? "Đơn đấu giá này đã khởi tạo phiên thanh toán Stripe. Vui lòng tiếp tục hoàn tất qua Stripe."
                    : "Chọn Ví Nexus hoặc thanh toán trực tiếp qua Stripe (Thẻ quốc tế)."}
                </p>
              </div>
            </div>

            <fieldset className="checkout-payment-methods" disabled={busy || cancelling}>
              <legend className="sr-only">Phương thức thanh toán</legend>
              <label
                className={`checkout-payment-choice${activeMethod === "Wallet" ? " is-selected" : ""}${isWalletDisabled ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name="auctionPaymentMethod"
                  value="Wallet"
                  checked={activeMethod === "Wallet"}
                  disabled={isWalletDisabled}
                  onChange={() => setSelectedMethod("Wallet")}
                />
                <span>
                  <strong>
                    Ví Nexus{" "}
                    {stripeStarted && <small>Đã chuyển sang Stripe</small>}
                  </strong>
                  <small>
                    Số dư khả dụng:{" "}
                    {wallet.loading && availableBalance === undefined
                      ? "Đang kiểm tra…"
                      : availableBalance !== undefined
                        ? formatMoney(availableBalance)
                        : "Không xác định"}
                    {insufficientWallet && !stripeStarted && " · Không đủ cho đơn này"}
                  </small>
                </span>
              </label>

              <label
                className={`checkout-payment-choice${activeMethod === "Stripe" ? " is-selected" : ""}${isStripeDisabled ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name="auctionPaymentMethod"
                  value="Stripe"
                  checked={activeMethod === "Stripe"}
                  disabled={isStripeDisabled}
                  onChange={() => setSelectedMethod("Stripe")}
                />
                <span>
                  <strong>Stripe (Thẻ quốc tế)</strong>
                  <small>
                    {stripeStarted
                      ? "Đang có phiên thanh toán Stripe chờ hoàn tất."
                      : isStripeDisabled
                        ? "Chỉ áp dụng cho đơn có số tiền thanh toán lớn hơn 0 ₫."
                        : "Thanh toán trực tuyến bằng thẻ qua cổng thanh toán Stripe."}
                  </small>
                </span>
              </label>
            </fieldset>

            {insufficientWallet && !stripeStarted && (
              <div className="auction-checkout-wallet-alert" role="status">
                <p>
                  Số dư Ví Nexus hiện tại chưa đủ để thanh toán{" "}
                  <strong>{formatMoney(data.totalAmount)}</strong>. Bạn có thể chọn thanh toán qua <strong>Stripe</strong> ở trên hoặc nạp thêm tiền vào Ví Nexus.
                </p>
                <div className="action-row">
                  <ButtonLink href={ROUTES.buyer.topUp} variant="secondary" small>
                    Nạp tiền vào Ví Nexus
                  </ButtonLink>
                  {!isStripeDisabled && (
                    <button
                      type="button"
                      className="button button-primary button-small"
                      onClick={() => setSelectedMethod("Stripe")}
                    >
                      Chuyển sang Stripe
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="auction-checkout-divider" />

            <div className="auction-checkout-decline">
              {!confirmCancel ? (
                <div className="action-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>
                    Không muốn tiếp tục mua sản phẩm này?
                  </span>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={busy || cancelling}
                    onClick={() => setConfirmCancel(true)}
                  >
                    Từ chối quyền mua
                  </button>
                </div>
              ) : (
                <div className="auction-checkout-decline-box" role="alert">
                  <p>
                    Nếu từ chối quyền mua, bạn có thể mất cọc và bị ghi nhận vi phạm thanh toán theo quy định phiên đấu giá.
                  </p>
                  <div className="action-row">
                    <button
                      type="button"
                      className="button button-danger button-small"
                      disabled={busy || cancelling}
                      onClick={() => void declineOrder()}
                    >
                      {cancelling ? "Đang xử lý…" : "Xác nhận từ chối quyền mua"}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      disabled={busy || cancelling}
                      onClick={() => setConfirmCancel(false)}
                    >
                      Quay lại
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <aside className="checkout-summary" aria-label="Tóm tắt đơn đấu giá">
            <h2>Tóm tắt đơn đấu giá</h2>

            <div className="auction-checkout-product-head">
              <ThumbnailBox src={productThumb} alt={data.productName} size={56} />
              <div className="auction-checkout-product-meta">
                <strong>
                  <TruncatedText text={data.productName} label="Sản phẩm đấu giá" block />
                </strong>
                <div className="auction-checkout-product-sub">
                  <span className="mono">{data.orderNo}</span>
                  <Badge tone={amounts.isBuyNow ? "indigo" : "sky"}>{amounts.sourceLabel}</Badge>
                </div>
              </div>
            </div>

            {effectiveDeadline && (
              <div className="auction-checkout-deadline">
                <span>Hạn thanh toán</span>
                <strong><CountdownInline end={effectiveDeadline} /></strong>
              </div>
            )}

            <div className="checkout-summary-line">
              <span>{amounts.winningLabel}</span>
              <strong>{formatMoney(data.winningAmount)}</strong>
            </div>
            <div className="checkout-summary-line">
              <span>{amounts.depositLabel}</span>
              <strong>−{formatMoney(data.depositAmount)}</strong>
            </div>
            <div className="checkout-summary-line">
              <span>Tiền hàng còn lại</span>
              <strong>{formatMoney(amounts.remainingGoodsAmount)}</strong>
            </div>
            <div className="checkout-summary-line">
              <span>Phí giao hàng (GHN)</span>
              <strong>{amounts.hasShippingFee ? formatMoney(data.shippingFeeAmount) : "Chờ nhập địa chỉ"}</strong>
            </div>

            <div className="checkout-summary-total">
              <span>{amounts.totalLabel}</span>
              <strong>{formatMoney(amounts.payableAmount)}</strong>
            </div>

            {amounts.isBuyNow && (
              <p>
                Tiền hàng đã được giữ trong Ví Nexus. Bạn chỉ cần thanh toán phần phí giao hàng trước{" "}
                <strong>{formatDeadline(effectiveDeadline)}</strong>.
              </p>
            )}

            {!amounts.hasTotalAmount || editingShipping ? (
              <button type="button" className="button checkout-place-order" disabled>
                {editingShipping ? "Lưu địa chỉ để cập nhật tổng thanh toán" : "Lưu địa chỉ nhận hàng để mở thanh toán"}
              </button>
            ) : activeMethod === "Wallet" ? (
              <button
                type="button"
                className="button checkout-place-order"
                disabled={!canPayNow || insufficientWallet}
                onClick={() => void pay("Wallet")}
              >
                {busy
                  ? "Đang xử lý thanh toán…"
                  : data.totalAmount === 0
                    ? "Xác nhận hoàn tất (0 ₫)"
                    : `Thanh toán bằng Ví Nexus · ${formatMoney(data.totalAmount)}`}
              </button>
            ) : (
              <button
                type="button"
                className="button checkout-place-order"
                disabled={!canPayNow || isStripeDisabled}
                onClick={() => void pay("Stripe")}
              >
                {busy
                  ? "Đang mở cổng Stripe…"
                  : stripeStarted
                    ? `Tiếp tục qua Stripe · ${formatMoney(data.totalAmount)}`
                    : `Thanh toán qua Stripe · ${formatMoney(data.totalAmount)}`}
              </button>
            )}

            {error && <p className="checkout-field-error" role="alert">{error}</p>}
            {success && <p className="form-success" role="status">{success}</p>}

            <div className="action-row" style={{ marginTop: 14, justifyContent: "space-between" }}>
              <Link href={ROUTES.buyer.wallet} style={{ fontSize: 13, fontWeight: 650, color: "var(--sky-dark)" }}>
                Kiểm tra Ví Nexus
              </Link>
              <Link href={ROUTES.buyer.auctionResult(effectiveAuctionId)} style={{ fontSize: 13, fontWeight: 650, color: "var(--muted)" }}>
                Xem kết quả phiên
              </Link>
            </div>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section className="auction-checkout-shell" aria-label="Chi tiết thanh toán đơn đấu giá">
      <nav className="checkout-breadcrumb" aria-label="Đường dẫn">
        <Link href={ROUTES.buyer.auctionOrders}>Đơn đấu giá</Link>
        <span aria-hidden="true">›</span>
        <Link href={ROUTES.buyer.auctionResult(effectiveAuctionId)}>Kết quả phiên</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{data.orderNo}</span>
      </nav>

      {showStepper && (
        <OrderProgressStepper
          status={timeline.data?.currentStatus ?? data.status}
          orderNo={data.orderNo}
          createdAt={data.createdAt}
          shippedAt={data.shippedAt}
          deliveredAt={data.deliveredAt}
        />
      )}

      {status === "PAID" && (
        <Card className="card-pad checkout-success-card" style={{ maxWidth: "none", margin: 0 }}>
          <div className="checkout-success-badge" aria-hidden="true">✓</div>
          <h1>Đã thanh toán đơn đấu giá</h1>
          <p className="checkout-success-lead">
            Đơn <strong>{data.orderNo}</strong> đã thanh toán{" "}
            <strong>{formatMoney(data.totalAmount)}</strong> qua{" "}
            <strong>{stripeStarted ? "Stripe (Thẻ quốc tế)" : "Ví Nexus"}</strong>.
            {data.sellerRespondDeadlineAt
              ? ` Người bán cần tiếp nhận và tạo vận đơn trước ${formatDeadline(data.sellerRespondDeadlineAt)}.`
              : " Hệ thống đang chờ người bán tiếp nhận đơn."}
          </p>
        </Card>
      )}

      {deadlinePassed && status === "PENDINGPAYMENT" && (
        <div className="notice" role="status">
          Đơn <strong>{data.orderNo}</strong> đã quá hạn thanh toán ({formatDeadline(effectiveDeadline)}). Hệ thống đang đối soát đóng đơn và xử lý cọc theo quy định.
        </div>
      )}

      {isClosed && (
        <div className="notice" role="status">
          Đơn <strong>{data.orderNo}</strong>{" "}
          {status === "EXPIRED"
            ? "đã quá hạn thanh toán nên không thể tiếp tục thanh toán."
            : status === "REFUNDED"
              ? "đã được hoàn tiền về Ví Nexus."
              : "đã bị hủy nên không thể thanh toán."}
        </div>
      )}

      <div className="auction-postpay-grid">
        <div className="auction-postpay-stack">
          <Card className="card-pad auction-order-payment">
            <div className="auction-checkout-product-head" style={{ marginBottom: 4 }}>
              <ThumbnailBox src={productThumb} alt={data.productName} size={56} />
              <div className="auction-checkout-product-meta">
                <strong>{data.productName}</strong>
                <div className="auction-checkout-product-sub">
                  <span className="mono">{data.orderNo}</span>
                  <Badge tone={semanticStatusTone(data.status)}>{auctionOrderStatusLabel(data.status)}</Badge>
                </div>
              </div>
            </div>

            {savedShipping && (
              <>
                <div className="info-row">
                  <span>Người nhận</span>
                  <strong>{[savedShipping.form.fullName, savedShipping.form.phoneNumber].filter(Boolean).join(" · ") || "—"}</strong>
                </div>
                <div className="info-row">
                  <span>Địa chỉ giao hàng</span>
                  <strong>{savedShipping.formattedLine}</strong>
                </div>
              </>
            )}

            <div className="info-row"><span>{amounts.winningLabel}</span><strong>{formatMoney(data.winningAmount)}</strong></div>
            <div className="info-row"><span>{amounts.depositLabel}</span><strong>−{formatMoney(data.depositAmount)}</strong></div>
            <div className="info-row"><span>Phí giao hàng</span><strong>{amounts.hasShippingFee ? formatMoney(data.shippingFeeAmount) : "Chưa có dữ liệu"}</strong></div>
            <div className="info-row"><span>Tổng đã thanh toán</span><strong>{formatMoney(data.totalAmount)}</strong></div>
            {data.paidAt && <div className="info-row"><span>Thời điểm thanh toán</span><strong>{formatDeadline(data.paidAt)}</strong></div>}

            {error && <p role="alert" className="notice">{error}</p>}
            {success && <p role="status" className="form-success">{success}</p>}

            {confirmedReceiptOrderId !== orderId && ["SHIPPED", "DELIVERED"].includes(status ?? "") && (
              <div className="auction-receipt">
                <p>Chỉ xác nhận sau khi bạn đã thực sự nhận được hàng đúng mô tả.</p>
                {confirmReceipt && (
                  <p role="alert">Xác nhận sẽ hoàn tất đơn và bắt đầu giải ngân tiền hàng cho người bán.</p>
                )}
                <div className="action-row">
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={busy}
                    onClick={() => (confirmReceipt ? void receive() : setConfirmReceipt(true))}
                  >
                    {confirmReceipt ? "Xác nhận đã nhận hàng" : "Tôi đã nhận hàng"}
                  </button>
                  {confirmReceipt && (
                    <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirmReceipt(false)}>
                      Quay lại
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="action-row" style={{ marginTop: 4 }}>
              <ButtonLink href={ROUTES.buyer.auctionResult(effectiveAuctionId)} variant="secondary" small>
                Xem kết quả đấu giá
              </ButtonLink>
              <ButtonLink href={ROUTES.buyer.auctionOrders} variant="secondary" small>
                Đơn đấu giá của tôi
              </ButtonLink>
              <ButtonLink href={ROUTES.buyer.wallet} variant="secondary" small>
                Kiểm tra Ví Nexus
              </ButtonLink>
            </div>
          </Card>

          {status === "COMPLETED" && (
            <>
              <PartnerReviewCard referenceType="Auction" referenceId={orderId} title="Đánh giá người bán" counterpart="người bán" />
              {data.productId && (
                <ProductReviewCard productId={data.productId} productName={data.productName} subOrderId={orderId} />
              )}
            </>
          )}
        </div>

        {canTrack && (
          <div className="auction-postpay-stack">
            <Card className="card-pad">
              <TrackingCodeBar
                carrierCode={effectiveCarrierCode}
                carrierName={timeline.data?.carrierName}
                trackingCode={effectiveTrackingCode}
              />
              <ShipmentTimelineList
                events={timeline.data?.timeline ?? []}
                loading={timeline.loading}
                refreshing={timeline.loading}
                onRefresh={() => {
                  order.reload();
                  timeline.reload();
                }}
                title="Hành trình giao hàng đấu giá"
              />
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}

import { EMPTY_GHN_SELECTION, validateGhnSelection, type GhnErrors, type GhnSelection } from "@/features/shipping/ghn-address";

export type AuctionShippingFormValues = {
  fullName: string;
  phoneNumber: string;
  addressLine: string;
};

export type AuctionShippingErrors = Partial<Record<keyof AuctionShippingFormValues, string>> & GhnErrors;

export type ParsedSavedAuctionShipping = {
  form: AuctionShippingFormValues;
  ghn: GhnSelection;
  formattedLine: string;
};

export function validateAuctionShipping(form: AuctionShippingFormValues, ghn: GhnSelection): AuctionShippingErrors {
  const errors: AuctionShippingErrors = {};
  if (form.fullName.trim().length < 2) errors.fullName = "Nhập họ tên người nhận.";
  if (!/^(0|\+84)\d{9,10}$/.test(form.phoneNumber.replace(/[\s.-]/g, ""))) {
    errors.phoneNumber = "Nhập số điện thoại Việt Nam hợp lệ, ví dụ 0901234567.";
  }
  if (form.addressLine.trim().length < 5) errors.addressLine = "Nhập địa chỉ nhận hàng cụ thể.";
  return { ...errors, ...validateGhnSelection(ghn) };
}

export function parseSavedAuctionShipping(
  raw: string | null | undefined,
  fallbackPhone?: string | null,
): ParsedSavedAuctionShipping | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const fullName = String(parsed.fullName ?? parsed.receiverName ?? "").trim();
    const phoneNumber = String(parsed.phoneNumber ?? parsed.contactPhone ?? parsed.receiverPhone ?? fallbackPhone ?? "").trim();
    const addressLine = String(parsed.addressLine ?? parsed.street ?? "").trim();
    const provinceName = String(parsed.provinceName ?? parsed.province ?? "").trim();
    const districtName = String(parsed.districtName ?? parsed.district ?? "").trim();
    const wardName = String(parsed.wardName ?? parsed.ward ?? "").trim();
    const provinceIdRaw = Number(parsed.provinceId);
    const districtIdRaw = Number(parsed.ghnDistrictId ?? parsed.districtId);
    const wardCode = String(parsed.ghnWardCode ?? parsed.wardCode ?? "").trim();

    const provinceId = Number.isFinite(provinceIdRaw) && provinceIdRaw > 0 ? provinceIdRaw : null;
    const districtId = provinceId && Number.isFinite(districtIdRaw) && districtIdRaw > 0 ? districtIdRaw : null;
    const ghn: GhnSelection = provinceId
      ? {
          provinceId,
          provinceName,
          districtId,
          districtName: districtId ? districtName : "",
          wardCode: districtId ? wardCode : "",
          wardName: districtId && wardCode ? wardName : "",
        }
      : { ...EMPTY_GHN_SELECTION, provinceName, districtName, wardName };

    const formattedLine = [addressLine, wardName, districtName, provinceName].filter(Boolean).join(", ");
    if (!formattedLine && !fullName) return null;
    return {
      form: { fullName, phoneNumber, addressLine },
      ghn,
      formattedLine: formattedLine || raw.trim(),
    };
  } catch {
    return {
      form: { fullName: "", phoneNumber: fallbackPhone?.trim() ?? "", addressLine: raw.trim() },
      ghn: EMPTY_GHN_SELECTION,
      formattedLine: raw.trim(),
    };
  }
}

export type AuctionOrderAmountsInput = {
  orderSource?: string | null;
  winningAmount: number;
  depositAmount: number;
  remainingAmount?: number | null;
  shippingFeeAmount: number | null;
  totalAmount: number | null;
};

export type AuctionOrderAmountsSummary = {
  isBuyNow: boolean;
  isSecondChance: boolean;
  sourceLabel: string;
  winningLabel: string;
  depositLabel: string;
  remainingGoodsAmount: number;
  hasShippingFee: boolean;
  hasTotalAmount: boolean;
  payableAmount: number;
  totalLabel: string;
};

export function describeAuctionOrderAmounts(order: AuctionOrderAmountsInput): AuctionOrderAmountsSummary {
  const source = (order.orderSource ?? "").trim().toUpperCase();
  const isBuyNow = source === "BUY_NOW";
  const isSecondChance = source === "SECOND_CHANCE";
  const remainingGoodsAmount =
    typeof order.remainingAmount === "number" && Number.isFinite(order.remainingAmount)
      ? order.remainingAmount
      : Math.max(0, order.winningAmount - order.depositAmount);
  const hasShippingFee = order.shippingFeeAmount !== null && order.shippingFeeAmount !== undefined && Number.isFinite(order.shippingFeeAmount);
  const hasTotalAmount = order.totalAmount !== null && order.totalAmount !== undefined && Number.isFinite(order.totalAmount);

  return {
    isBuyNow,
    isSecondChance,
    sourceLabel: isBuyNow ? "Mua ngay" : isSecondChance ? "Cơ hội thứ hai" : "Thắng đấu giá",
    winningLabel: isBuyNow ? "Giá mua ngay" : "Giá chốt phiên",
    depositLabel: isBuyNow ? "Tiền hàng đã giữ (gồm cọc)" : "Tiền cọc được trừ",
    remainingGoodsAmount,
    hasShippingFee,
    hasTotalAmount,
    payableAmount: hasTotalAmount ? (order.totalAmount as number) : remainingGoodsAmount,
    totalLabel: hasTotalAmount ? "Tổng cần thanh toán" : "Tạm tính (chưa gồm phí ship)",
  };
}

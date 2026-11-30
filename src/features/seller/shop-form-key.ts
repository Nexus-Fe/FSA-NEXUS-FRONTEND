import type { GhnCheck } from "@/features/shipping/ghn-address";
import type { SafeRegistrationDraft, SellerProfile } from "./services/seller.service";

/**
 * The key of the shop profile form. The form's fields are uncontrolled (they start from the saved values), so a new key is how a reload of
 * the profile puts new saved values into them. The key must NOT change while the seller is editing: a new key re-creates the form and the
 * character just typed (or the GHN choice just made) is lost.
 *
 * - not editing: follow the saved data, so a reload or a save shows the saved values;
 * - editing: keep the key the form already has, whatever the reload brought.
 */
export function nextShopFormKey(currentKey: string, savedKey: string, editing: boolean): string {
  return editing ? currentKey : savedKey;
}

/** Every value the shop form starts from. A field missing here would keep showing its old text when only that field changes on a reload. */
export function shopFormSavedKey(saved: {
  shopName: string;
  hotline: string;
  provinceId: string;
  districtId: string;
  wardCode: string;
  streetAddress: string;
}): string {
  return JSON.stringify([saved.shopName, saved.hotline, saved.provinceId, saved.districtId, saved.wardCode, saved.streetAddress]);
}

export type ResolvedSellerShopProfile = {
  sellerId: string;
  shopName: string;
  hotline: string;
  provinceId: string;
  districtId: string;
  wardCode: string;
  streetAddress: string;
  status: string;
  ghnShopId: string;
  ratingAvg: number | null;
  totalProducts: number | null;
};

type RawRecord = Record<string, unknown>;

export function resolveSellerShopProfile(
  data: Partial<SellerProfile> & RawRecord,
  draft: SafeRegistrationDraft | null,
  fallbackSellerId = "",
): ResolvedSellerShopProfile {
  const pickupObj =
    typeof data.pickupAddress === "object" && data.pickupAddress !== null
      ? (data.pickupAddress as RawRecord)
      : null;
  const warehouseObj =
    typeof data.warehouseAddress === "object" && data.warehouseAddress !== null
      ? (data.warehouseAddress as RawRecord)
      : null;
  const address = pickupObj ?? warehouseObj ?? {};

  const shopName = String(data.shopName ?? draft?.shopName ?? "");
  const hotline = String(data.hotline ?? draft?.hotline ?? "");
  const provinceId = String(address.provinceId ?? data.provinceId ?? draft?.warehouseAddress.provinceId ?? "");
  const districtId = String(address.districtId ?? data.districtId ?? draft?.warehouseAddress.districtId ?? "");
  const wardCode = String(address.wardCode ?? data.wardCode ?? draft?.warehouseAddress.wardCode ?? "");
  const streetAddress = String(
    address.streetAddress ??
      (typeof data.pickupAddress === "string" ? data.pickupAddress : "") ??
      draft?.warehouseAddress.streetAddress ??
      "",
  );
  const sellerId = String(data.sellerId ?? data.userId ?? fallbackSellerId ?? "");
  const status = String(data.status ?? draft?.status ?? "Chưa xác nhận");
  const ghnShopId = data.ghnShopId ? String(data.ghnShopId) : "";
  const ratingAvg = typeof data.ratingAvg === "number" && Number.isFinite(data.ratingAvg) ? data.ratingAvg : null;
  const totalProducts = typeof data.totalProducts === "number" && Number.isFinite(data.totalProducts) ? data.totalProducts : null;

  return {
    sellerId,
    shopName,
    hotline,
    provinceId,
    districtId,
    wardCode,
    streetAddress,
    status,
    ghnShopId,
    ratingAvg,
    totalProducts,
  };
}

export type SellerShopState = {
  dirty: boolean;
  busy: boolean;
  error: string;
  saved: string;
  locationCheck: GhnCheck;
  formKey: string;
  resetVersion: number;
};

export type SellerShopAction =
  | { type: "SYNC_SAVED_KEY"; savedKey: string }
  | { type: "MARK_DIRTY" }
  | { type: "SET_LOCATION_CHECK"; check: GhnCheck }
  | { type: "SUBMIT_START" }
  | { type: "SUBMIT_SUCCESS"; message: string }
  | { type: "SUBMIT_ERROR"; message: string }
  | { type: "CLEAR_SAVED" }
  | { type: "RESET_FORM"; savedKey: string };

export function createInitialSellerShopState(savedKey: string): SellerShopState {
  return {
    dirty: false,
    busy: false,
    error: "",
    saved: "",
    locationCheck: { state: "empty" },
    formKey: savedKey,
    resetVersion: 0,
  };
}

export function sellerShopReducer(state: SellerShopState, action: SellerShopAction): SellerShopState {
  switch (action.type) {
    case "SYNC_SAVED_KEY": {
      const nextKey = nextShopFormKey(state.formKey, action.savedKey, state.dirty);
      if (nextKey === state.formKey) return state;
      return { ...state, formKey: nextKey };
    }
    case "MARK_DIRTY":
      if (state.dirty && !state.saved) return state;
      return { ...state, dirty: true, saved: "" };
    case "SET_LOCATION_CHECK":
      return { ...state, locationCheck: action.check };
    case "SUBMIT_START":
      return { ...state, busy: true, error: "", saved: "" };
    case "SUBMIT_SUCCESS":
      return { ...state, busy: false, dirty: false, error: "", saved: action.message };
    case "SUBMIT_ERROR":
      return { ...state, busy: false, error: action.message };
    case "CLEAR_SAVED":
      return state.saved ? { ...state, saved: "" } : state;
    case "RESET_FORM":
      return {
        ...state,
        dirty: false,
        error: "",
        saved: "",
        formKey: action.savedKey,
        resetVersion: state.resetVersion + 1,
      };
  }
}

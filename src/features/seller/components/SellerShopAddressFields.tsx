"use client";

import { createContext, useContext, useState, type Dispatch } from "react";
import { GhnLocationSelect } from "@/features/shipping/GhnLocationSelect";
import { selectionFromCodes, type GhnCheck, type GhnSelection } from "@/features/shipping/ghn-address";
import { locationService } from "@/features/shipping/location.service";
import { useApiResource } from "@/lib/api/use-api-resource";
import type { ResolvedSellerShopProfile, SellerShopAction, SellerShopState } from "../shop-form-key";

export type SellerShopContextValue = {
  state: SellerShopState;
  profile: ResolvedSellerShopProfile;
};

/**
 * Split Read/Dispatch Context for Parent–Child state coordination on `/seller/shop`:
 * - Parent (`SellerShopScreen`) owns canonical API data, form dirty/busy/error/saved flags, and formKey reset.
 * - Children (`SellerShopAddressFields`, `SavedShopArea`) keep their own colocated GHN selection/lookup state
 *   and subscribe only to what they need, avoiding redundant re-renders or prop drilling.
 */
export const SellerShopStateContext = createContext<SellerShopContextValue | null>(null);
export const SellerShopDispatchContext = createContext<Dispatch<SellerShopAction> | null>(null);

export function useSellerShopState(): SellerShopContextValue | null {
  return useContext(SellerShopStateContext);
}

export function useSellerShopDispatch(): Dispatch<SellerShopAction> | null {
  return useContext(SellerShopDispatchContext);
}

/**
 * Pickup address of the shop: province, district and ward come from the GHN lists, like every other address form. The three codes are sent
 * under the same field names as before (`provinceId`, `districtId`, `wardCode`), so the save of the shop profile does not change.
 * A saved code that GHN no longer lists is cleared with the levels below it and the user is asked to choose again (see GhnLocationSelect);
 * the form cannot be saved until the three levels are chosen, because the selects are required.
 */
export function SellerShopAddressFields({ provinceId, districtId, wardCode, streetAddress, onCheck }: {
  provinceId?: string;
  districtId?: string;
  wardCode?: string;
  streetAddress?: string;
  onCheck?: (check: GhnCheck) => void;
} = {}) {
  const shopCtx = useSellerShopState();
  const dispatch = useSellerShopDispatch();

  const resolvedProvinceId = provinceId ?? shopCtx?.profile.provinceId ?? "";
  const resolvedDistrictId = districtId ?? shopCtx?.profile.districtId ?? "";
  const resolvedWardCode = wardCode ?? shopCtx?.profile.wardCode ?? "";
  const resolvedStreetAddress = streetAddress ?? shopCtx?.profile.streetAddress ?? "";

  // Colocated child state: keeps GHN cascading dropdown selection local to this subtree.
  const [selection, setSelection] = useState<GhnSelection>(() =>
    selectionFromCodes(resolvedProvinceId, resolvedDistrictId, resolvedWardCode),
  );
  // Only an address the seller chose herself is protected from a reload of the profile; typing in other fields while the profile is still
  // loading must not stop the saved address from arriving.
  const [chosenByUser, setChosenByUser] = useState(false);

  // The profile can arrive after the form first renders, or be reloaded after a save: take the new codes when they change.
  const parentCodes = `${resolvedProvinceId}|${resolvedDistrictId}|${resolvedWardCode}`;
  const [seenParentCodes, setSeenParentCodes] = useState(parentCodes);
  if (seenParentCodes !== parentCodes) {
    setSeenParentCodes(parentCodes);
    if (!chosenByUser) setSelection(selectionFromCodes(resolvedProvinceId, resolvedDistrictId, resolvedWardCode));
  }

  const handleCheck = (check: GhnCheck) => {
    dispatch?.({ type: "SET_LOCATION_CHECK", check });
    onCheck?.(check);
  };

  return <>
    <h3>Địa chỉ lấy hàng</h3>
    <div className="form-grid">
      <GhnLocationSelect
        value={selection}
        onChange={(next, source) => {
          if (source === "user") {
            setChosenByUser(true);
            dispatch?.({ type: "MARK_DIRTY" });
          }
          setSelection(next);
        }}
        onCheck={handleCheck}
      />
      <input type="hidden" name="provinceId" value={selection.provinceId ?? ""} />
      <input type="hidden" name="districtId" value={selection.districtId ?? ""} />
      <input type="hidden" name="wardCode" value={selection.wardCode} />
      <label className="field-wrap" htmlFor="seller-shop-street">Địa chỉ cụ thể
        <input id="seller-shop-street" className="field" name="streetAddress" required defaultValue={resolvedStreetAddress} />
      </label>
    </div>
  </>;
}

/** The saved pickup area as names. When GHN cannot confirm the codes it shows them as codes and does not call them wrong. */
export function SavedShopArea({ provinceId, districtId, wardCode }: { provinceId?: string; districtId?: string; wardCode?: string } = {}) {
  const shopCtx = useSellerShopState();
  const resolvedProvinceId = provinceId ?? shopCtx?.profile.provinceId ?? "";
  const resolvedDistrictId = districtId ?? shopCtx?.profile.districtId ?? "";
  const resolvedWardCode = wardCode ?? shopCtx?.profile.wardCode ?? "";

  const province = Number(resolvedProvinceId) > 0 ? Number(resolvedProvinceId) : null;
  const district = Number(resolvedDistrictId) > 0 ? Number(resolvedDistrictId) : null;
  const provinces = useApiResource(province ? "ghn-provinces" : null, (signal) => locationService.provinces(signal));
  const districts = useApiResource(province && district ? `ghn-districts:${province}` : null, (signal) => locationService.districts(province as number, signal));
  const wards = useApiResource(district && resolvedWardCode ? `ghn-wards:${district}` : null, (signal) => locationService.wards(district as number, signal));

  if (!province) return <>—</>;
  const names = [
    provinces.data?.items.find((entry) => entry.provinceId === province)?.provinceName,
    districts.data?.items.find((entry) => entry.districtId === district)?.districtName,
    wards.data?.items.find((entry) => entry.wardCode === resolvedWardCode)?.wardName,
  ].filter(Boolean);
  if (names.length === (district ? (resolvedWardCode ? 3 : 2) : 1)) return <>{names.join(" · ")}</>;
  return <>{provinces.loading || districts.loading || wards.loading ? "Đang tải…" : `Mã GHN ${province}/${district ?? "—"}/${resolvedWardCode || "—"} (chưa xác nhận được tên)`}</>;
}

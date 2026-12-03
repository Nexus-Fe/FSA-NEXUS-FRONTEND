"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { describeAddress, sortAddresses } from "./address-rules";
import { addressService, type UserAddress } from "./services/address.service";

/** Lets the buyer fill the checkout form from the address book. A failure here never blocks typing an address by hand. */
export function SavedAddressPicker({ onPick, disabled = false, autoSelectDefault = false, selectedAddressId }: {
  onPick: (address: UserAddress) => void;
  disabled?: boolean;
  autoSelectDefault?: boolean;
  selectedAddressId?: string;
}) {
  const addresses = useApiResource("checkout-address-book", (signal) => addressService.list(signal));
  const list = sortAddresses(addresses.data ?? []);
  const initialSelectionApplied = useRef(false);
  const defaultAddress = list.find((entry) => entry.isDefault) ?? list[0];
  useEffect(() => {
    if (!autoSelectDefault || !defaultAddress || initialSelectionApplied.current) return;
    initialSelectionApplied.current = true;
    onPick(defaultAddress);
  }, [autoSelectDefault, defaultAddress, onPick]);
  if (addresses.loading || addresses.error) return null;
  if (list.length === 0) {
    return <p className="checkout-voucher-selected">Bạn chưa lưu địa chỉ nào. <Link href={ROUTES.auth.addresses}>Thêm vào sổ địa chỉ</Link></p>;
  }
  const selection = selectedAddressId === undefined
    ? { defaultValue: autoSelectDefault ? defaultAddress?.id ?? "" : "" }
    : { value: selectedAddressId };
  return (
    <label className="field-wrap">Chọn từ sổ địa chỉ
      <select className="field" {...selection} disabled={disabled} onChange={(event) => { const found = list.find((entry) => entry.id === event.target.value); if (found) onPick(found); }}>
        <option value="" disabled={selectedAddressId !== undefined}>Chọn một địa chỉ đã lưu</option>
        {list.map((entry) => <option key={entry.id} value={entry.id}>{(entry.isDefault ? "[Mặc định] " : "") + entry.recipientName + " · " + describeAddress(entry)}</option>)}
      </select>
    </label>
  );
}

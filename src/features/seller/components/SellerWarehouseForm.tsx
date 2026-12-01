"use client";

import { Notice } from "@/components/ui/Notice";
import { useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { GhnLocationSelect } from "@/features/shipping/GhnLocationSelect";
import { EMPTY_GHN_SELECTION, validateGhnSelection, type GhnErrors, type GhnSelection } from "@/features/shipping/ghn-address";
import { sellerCatalogService, type WarehouseInfo } from "../services/catalog.service";
import type { WarehouseReadiness } from "../warehouse-readiness";

export type WarehouseAddressPrefill = { provinceId: string; districtId: string; wardCode: string; streetAddress: string; phone: string };

/**
 * Completes the warehouse the seller already has (the server never lets the seller create a second one from here). The district and ward
 * come from the GHN lists the back end serves, so the codes the carrier needs are always real.
 * With no warehouse there is nothing to edit: the seller is told staff must restore it, and no button creates one.
 */
export function SellerWarehouseGate({ readiness, warehouse, onSaved }: {
  readiness: WarehouseReadiness;
  warehouse: WarehouseInfo | null;
  /** The shop profile address; kept in the props for callers, the selection is made from the GHN lists. */
  profile?: WarehouseAddressPrefill;
  onSaved: () => void;
}) {
  const [name, setName] = useState(warehouse?.name ?? "");
  const [phone, setPhone] = useState(warehouse?.contactPhone ?? "");
  const [street, setStreet] = useState(warehouse?.address ?? "");
  const [ghn, setGhn] = useState<GhnSelection>(EMPTY_GHN_SELECTION);
  const [ghnErrors, setGhnErrors] = useState<GhnErrors>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [saved, setSaved] = useState("");
  // The warehouse can arrive after the form first renders or change after a save; the fields follow it until the user starts typing.
  const [touched, setTouched] = useState(false);
  const [editing, setEditing] = useState(false);
  const [locationChanged, setLocationChanged] = useState(false);
  const warehouseKey = [warehouse?.id, warehouse?.name, warehouse?.contactPhone, warehouse?.address].join("|");
  const [seenWarehouseKey, setSeenWarehouseKey] = useState(warehouseKey);
  if (seenWarehouseKey !== warehouseKey) {
    setSeenWarehouseKey(warehouseKey);
    if (!touched) {
      setName(warehouse?.name ?? "");
      setPhone(warehouse?.contactPhone ?? "");
      setStreet(warehouse?.address ?? "");
    }
  }

  if (readiness === "none" || !warehouse) {
    return <Notice tone="danger" role="alert" id="warehouse-gate" style={{ marginBottom: 16 }}>
      Gian hàng chưa có kho. Nhân viên cần khôi phục kho cho gian hàng của bạn, hãy liên hệ hỗ trợ. Trong lúc đó bạn chưa nhận được đơn hàng.
    </Notice>;
  }

  if (readiness === "ready" && !editing) {
    return <Card className="card-pad" style={{ marginBottom: 16 }}>
      <h2>Thông tin lấy hàng</h2>
      <p>Số điện thoại lấy hàng của kho: {warehouse.contactPhone || "Chưa cập nhật"}</p>
      <button type="button" className="button button-secondary" onClick={() => { setEditing(true); setSaved(""); }}>
        Chỉnh sửa thông tin kho
      </button>
      {saved && <p className="form-success" role="status">{saved}</p>}
    </Card>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !warehouse) return;
    const updateLocation = readiness !== "ready" || locationChanged;
    const found = updateLocation ? validateGhnSelection(ghn) : {};
    setGhnErrors(found);
    if (Object.keys(found).length > 0 || (updateLocation && !ghn.districtId)) return;
    if (!/^(?:0|\+?84)(?:[35789]\d{8}|2\d{9})$/.test(phone.trim())) {
      setProblem("Nhập số điện thoại lấy hàng hợp lệ, ví dụ 0912345678.");
      return;
    }
    if (!street.trim()) { setProblem("Nhập địa chỉ cụ thể của kho."); return; }
    setProblem("");
    setBusy(true);
    setFailure(null);
    setSaved("");
    try {
      await sellerCatalogService.updateWarehouse(warehouse.id, {
        name: name.trim() || warehouse.name,
        address: street.trim(),
        contactPhone: phone.trim(),
        ...(updateLocation && ghn.districtId ? {
          provinceName: ghn.provinceName,
          provinceId: ghn.provinceId ?? undefined,
          districtId: ghn.districtId,
          wardCode: ghn.wardCode,
        } : {}),
      });
      setSaved("Đã cập nhật kho. Bạn có thể nhận đơn và tạo vận đơn.");
      setTouched(false);
      setEditing(false);
      setLocationChanged(false);
      setGhn(EMPTY_GHN_SELECTION);
      onSaved();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return <Card className="card-pad" style={{ marginBottom: 16 }}>
    <h2>{readiness === "ready" ? "Chỉnh sửa thông tin kho" : "Hoàn thiện địa chỉ kho"}</h2>
    {readiness !== "ready" && <Notice tone="warning" role="status">Kho chưa có đủ quận và phường lấy hàng. Chọn địa chỉ rồi lưu.</Notice>}
    <form className="auth-fields" onSubmit={(event) => void submit(event)} noValidate>
      <label className="field-wrap">Tên kho<input className="field" maxLength={150} disabled={busy} value={name} onChange={(event) => { setTouched(true); setName(event.target.value); }} /></label>
      <label className="field-wrap">Số điện thoại lấy hàng<input className="field" type="tel" maxLength={20} disabled={busy} value={phone} onChange={(event) => { setTouched(true); setPhone(event.target.value); }} /></label>
      <label className="field-wrap">Địa chỉ cụ thể (số nhà, đường)<input className="field" disabled={busy} value={street} onChange={(event) => { setTouched(true); setStreet(event.target.value); }} /></label>
      {problem && <p className="form-error" role="alert">{problem}</p>}
      {readiness === "ready" && !locationChanged && <button type="button" className="button button-secondary" onClick={() => setLocationChanged(true)}>Đổi khu vực lấy hàng</button>}
      {(readiness !== "ready" || locationChanged) && <GhnLocationSelect value={ghn} errors={ghnErrors} disabled={busy} onChange={(next) => { setGhn(next); setGhnErrors({}); }} />}
      <div className="action-row">
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu kho"}</button>
        {readiness === "ready" && <button type="button" className="button button-secondary" disabled={busy} onClick={() => {
          setEditing(false);
          setTouched(false);
          setName(warehouse.name);
          setPhone(warehouse.contactPhone ?? "");
          setStreet(warehouse.address ?? "");
          setLocationChanged(false);
          setGhn(EMPTY_GHN_SELECTION);
          setGhnErrors({});
          setProblem("");
          setFailure(null);
        }}>Hủy</button>}
      </div>
      {failure != null && <ErrorState cause={failure} operation="write" />}
      {saved && <p className="form-success" role="status">{saved}</p>}
    </form>
  </Card>;
}

"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Notice } from "@/components/ui/Notice";
import { Card } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import type { ResourceState } from "@/lib/api/use-api-resource";
import { describeBackfill, describeShadowResult, shadowSwitchTarget } from "./ledger-control-rules";
import { ledgerService, type LedgerStatus } from "./ledger.service";
import "../admin-ops.css";

/**
 * Admin only. The shadow ledger starts off. Switching sends the version the screen last read, so a change made by another admin is
 * refused instead of silently overwritten; the same switch twice changes nothing. Turning it off is also the emergency stop.
 */
export function LedgerControlPanel({ status, onChange }: { status: ResourceState<LedgerStatus>; onChange: () => void }) {
  const [confirm, setConfirm] = useState<"switch" | "backfill" | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const data = status.data;
  const target = shadowSwitchTarget(data);

  async function run() {
    if (!confirm || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      if (confirm === "switch") {
        if (!target) return;
        setNotice(describeShadowResult(await ledgerService.setShadow(target.enable, target.expectedVersion)));
      } else {
        setNotice(describeBackfill(await ledgerService.backfill()));
      }
      setConfirm(null);
      onChange();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return <Card className="card-pad admin-ops-stack">
    <h2>Ghi sổ tự động</h2>
    {status.error != null && <ErrorState cause={status.error} operation="read" onRetry={status.reload} />}
    {status.loading && !data ? <p>Đang tải…</p> : data && <>
      <p>{data.enabled ? "Đang bật. Các thay đổi số dư mới sẽ được đưa vào hàng đợi ghi sổ." : "Đang tắt. Sổ giữ lại các bút toán đã ghi."} Phiên bản {data.version ?? "?"}{data.shadowEpoch != null ? ` · kỳ ${data.shadowEpoch}` : ""}.</p>
      {notice && <Notice tone="success" role="status">{notice}</Notice>}
      <div className="action-row">
        {target && <button type="button" className={"button " + (target.enable ? "button-primary" : "button-danger")} onClick={() => { setFailure(null); setConfirm("switch"); }}>{target.enable ? "Bật sổ bóng" : "Tắt khẩn cấp"}</button>}
        <button type="button" className="button button-secondary" onClick={() => { setFailure(null); setConfirm("backfill"); }}>Ghi bù lịch sử cũ</button>
      </div>
    </>}
    <ConfirmDialog open={confirm !== null} tone={confirm === "switch" && target && !target.enable ? "danger" : "default"} title={confirm === "switch" ? (target?.enable ? "Bật sổ cái bóng?" : "Tắt sổ cái bóng?") : "Ghi bù lịch sử cũ?"} confirmLabel={confirm === "switch" ? (target?.enable ? "Bật" : "Tắt") : "Ghi bù"} busy={busy} error={failure} onConfirm={() => void run()} onClose={() => setConfirm(null)}>
      {confirm === "switch"
        ? <p>{target?.enable ? "Từ lúc bật, các thay đổi số dư mới sẽ được đưa vào hàng đợi ghi sổ. Thao tác này giữ nguyên số dư ví." : "Sổ ngừng nhận thay đổi số dư mới và giữ lại các bút toán đã ghi."}</p>
        : <p>Hệ thống ghi bù cho các ví có lịch sử giao dịch liền mạch từ số dư 0. Kết quả sẽ cho biết có bao nhiêu ví được ghi bù hoặc bị bỏ qua.</p>}
    </ConfirmDialog>
  </Card>;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminPagination, Badge, Card, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { CopyableId } from "@/components/ui/CopyableId";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataState } from "@/components/ui/States";
import { Notice } from "@/components/ui/Notice";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { AUCTION_REPORT_REASON, REPORT_STATUS, statusLabel as mapStatusLabel } from "@/lib/status-labels";
import { auctionStatusTone, statusLabel } from "./contract";
import { attentionReasons, auctionOpsService, checkOpsReason, type AuctionReport } from "./ops.service";
import "./auction-portal.css";

type Tab = "attention" | "reports";

/** Auction operations for admin and staff: auctions needing attention, and the reports buyers filed. Detail actions live on the auction page. */
export function AuctionOpsScreen({ role }: { role: "admin" | "staff" }) {
  const [tab, setTab] = useState<Tab>("attention");
  return (
    <>
      <PageHeading title="Vận hành đấu giá" description="Phiên cần chú ý và báo cáo từ người dùng." />
      <FluidChoiceBar compact ariaLabel="Vận hành đấu giá" options={[{ value: "attention", label: "Cần chú ý" }, { value: "reports", label: "Báo cáo đấu giá" }]} value={tab} onChange={setTab} />
      <div className="ap-tab-panel">{tab === "attention" ? <AttentionTab role={role} /> : <ReportsTab />}</div>
    </>
  );
}

function AttentionTab({ role }: { role: "admin" | "staff" }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const list = useApiResource(`ops-attention:${page}:${pageSize}`, (signal) => auctionOpsService.attention(page, signal, pageSize), { keepPreviousData: true });
  return (
    <Card className="ap-table-card">
      <DataState loading={list.loading} keepContentWhileLoading={Boolean(list.data)} busy={list.refreshing} error={list.error} empty={!list.data?.items.length} emptyTitle="Không có phiên nào cần chú ý" onRetry={list.reload}>
        <div className="table-scroll">
          <table className="data-table ap-wide-table">
            <thead><tr><th style={{ width: 64 }}>Ảnh</th><th>Phiên</th><th>Trạng thái</th><th>Giá hiện tại</th><th>Vấn đề</th><th>Mở</th></tr></thead>
            <tbody>
              {list.data?.items.map((item) => (
                <tr key={item.auctionId}>
                  <td>
                    <ThumbnailBox
                      src={resolveImageUrl(item.primaryImageUrl ?? null)}
                      alt={item.productName ?? "Sản phẩm đấu giá"}
                    />
                  </td>
                  <td>
                    <strong><TruncatedText text={item.productName ?? "Sản phẩm chưa có tên"} label="Sản phẩm đấu giá" maxWidth={240} /></strong>
                    <div className="ap-id-row"><CopyableId id={item.auctionId} /></div>
                  </td>
                  <td><Badge tone={auctionStatusTone(item.status)}>{statusLabel(item.status)}</Badge></td>
                  <td className="tabular-nums">{formatMoney(item.currentPriceAmount ?? item.startPriceAmount)}</td>
                  <td><div className="ap-badges">{attentionReasons(item).map((reason) => <Badge key={reason} tone="amber">{reason}</Badge>)}</div></td>
                  <td><Link className="button button-secondary button-small" href={`/${role}/auctions/${encodeURIComponent(item.auctionId)}`}>Xử lý</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>
      {list.data && <AdminPagination page={page} pageSize={list.data.pagination.pageSize} totalItems={list.data.pagination.totalCount} totalPages={list.data.pagination.totalPages} loading={list.loading} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} itemLabel="phiên" />}
    </Card>
  );
}

function ReportsTab() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [status, setStatus] = useState("");
  const list = useApiResource(`ops-reports:${page}:${pageSize}:${status}`, (signal) => auctionOpsService.reports(page, status, signal, pageSize), { keepPreviousData: true });
  const [target, setTarget] = useState<AuctionReport | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  async function dismiss() {
    if (!target) return;
    const issue = checkOpsReason(note);
    if (issue) { setProblem(issue); return; }
    setProblem("");
    setBusy(true);
    setFailure(null);
    try {
      const result = await auctionOpsService.dismissReports(target.auctionId, note.trim());
      setNotice(`Đã bác ${result.dismissedCount} báo cáo của phiên này và báo lại cho người gửi.`);
      setTarget(null);
      setNote("");
      list.reload();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <Notice tone="success" role="status">{notice}</Notice>}
      <Card className="card-pad ap-filter-card">
        <div className="ops-filters ap-single-filter">
          <label className="field-wrap">Trạng thái<input className="field" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} placeholder="Ví dụ: Pending" /></label>
        </div>
      </Card>
      <Card className="ap-table-card">
        <DataState loading={list.loading} keepContentWhileLoading={Boolean(list.data)} busy={list.refreshing} error={list.error} empty={!list.data?.items.length} emptyTitle="Không có báo cáo nào" onRetry={list.reload}>
          <div className="table-scroll">
            <table className="data-table ap-wide-table">
              <thead><tr><th>Phiên</th><th>Lý do</th><th>Mô tả</th><th>Trạng thái</th><th>Gửi lúc</th><th>Thao tác</th></tr></thead>
              <tbody>
                {list.data?.items.map((report) => (
                  <tr key={report.reportId}>
                    <td><TruncatedText text={report.auctionTitle ?? report.auctionId} label="Phiên đấu giá" maxWidth={220} /></td>
                    <td>{mapStatusLabel(AUCTION_REPORT_REASON, report.reason)}</td>
                    <td><TruncatedText text={report.description} label="Mô tả báo cáo" maxWidth={240} /></td>
                    <td><Badge tone={report.status === "Pending" ? "amber" : "slate"}>{mapStatusLabel(REPORT_STATUS, report.status)}</Badge>{report.adminNote && <><br /><small>{report.adminNote}</small></>}</td>
                    <td>{formatDateTimeVN(report.createdAt)}</td>
                    <td>{report.status === "Pending" && <button type="button" className="button button-secondary button-small" onClick={() => { setFailure(null); setProblem(""); setNote(""); setTarget(report); }}>Bác báo cáo</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataState>
        {list.data && <AdminPagination page={page} pageSize={list.data.pagination.pageSize} totalItems={list.data.pagination.totalCount} totalPages={list.data.pagination.totalPages} loading={list.loading} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} itemLabel="báo cáo" />}
        <ConfirmDialog open={target !== null} title="Bác các báo cáo của phiên này?" confirmLabel="Bác báo cáo" busy={busy} error={failure} onConfirm={() => void dismiss()} onClose={() => setTarget(null)}>
          <p>Mọi báo cáo đang chờ của phiên này bị bác và người gửi được thông báo. Chỉ làm khi không thấy vi phạm.</p>
          <label className="field-wrap ap-dialog-field">Ghi chú gửi người báo cáo (bắt buộc)<textarea className="field" rows={3} value={note} disabled={busy} aria-invalid={Boolean(problem)} onChange={(event) => setNote(event.target.value)} /></label>
          {problem && <Notice tone="danger" role="alert">{problem}</Notice>}
        </ConfirmDialog>
      </Card>
    </>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { AdminPagination, Badge, Card, clickableRowProps, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { CopyableId } from "@/components/ui/CopyableId";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Notice } from "@/components/ui/Notice";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useApiResource } from "@/lib/api/use-api-resource";
import { describeLookupFailure } from "@/lib/api/lookup-failure";
import { FeatureUnavailable, useFeature } from "@/lib/features/FeatureProvider";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { balanceTone, findingLabel, findingStatus, transactionTypes } from "./ledger-outcome";
import { JournalContent } from "./JournalContent";
import { ledgerService, type Finding } from "./ledger.service";
import "../admin-ops.css";

const date = (value?: string | null) => formatDateTimeVN(value);
const paging = (page: number, pageSize: number, totalCount: number, totalPages: number, onPageChange: (page: number) => void, onPageSizeChange: (pageSize: number) => void, loading = false) => <AdminPagination page={page} pageSize={pageSize} totalItems={totalCount} totalPages={totalPages} loading={loading} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} itemLabel="mục" />;
const failure = (error: unknown) => <Notice tone="danger" role="alert">{describeLookupFailure(error, "dữ liệu tài chính")}</Notice>;
const txStatusLabels: Record<string, string> = { Pending: "Đang chờ", Success: "Thành công", Failed: "Thất bại", Cancelled: "Đã hủy" };
const runStatusLabels: Record<string, string> = { Completed: "Hoàn tất", Partial: "Một phần · chưa kết luận", Running: "Đang chạy", Pending: "Đang chờ", Failed: "Thất bại" };
const severityLabels: Record<string, string> = { Critical: "Nghiêm trọng", High: "Cao", Medium: "Trung bình", Low: "Thấp", Info: "Thông tin" };

export function LedgerTransactionsScreen() {
  const enabled = useFeature("ledger");
  return enabled ? <LedgerTransactionsContent /> : <FeatureUnavailable />;
}
function LedgerTransactionsContent() {
  const [page, setPage] = useState(1); const [walletId, setWalletId] = useState(""); const [type, setType] = useState(""); const [status, setStatus] = useState(""); const [fromDate, setFromDate] = useState(""); const [toDate, setToDate] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const data = useApiResource(`finance-ledger:${page}:${pageSize}:${walletId}:${type}:${status}:${fromDate}:${toDate}`, (signal) => ledgerService.ledger({ page, pageSize, walletId, type, status, fromDate, toDate }, signal), { keepPreviousData: true });
  return <div className="page-stack">
    <PageHeading title="Sổ giao dịch" description="Các khoản đã ghi nhận trong ví trên toàn hệ thống." />
    <Card className="card-pad">
      <div className="ops-filters admin-ops-filters">
        <label>Mã ví<input className="field" value={walletId} onChange={(e) => { setWalletId(e.target.value); setPage(1); }} /></label>
        <label>Loại<select className="select-field" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">Tất cả</option>{Object.entries(transactionTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Trạng thái<select className="select-field" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả</option>{Object.entries(txStatusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Từ ngày<input className="field" type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} /></label>
        <label>Đến ngày<input className="field" type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} /></label>
      </div>
    </Card>
    <Card>
      {data.loading && !data.data ? <TableSkeleton rows={5} cols={7} label="Đang tải sổ giao dịch…" /> : data.error ? failure(data.error) : !data.data?.items.length ? <NoData title="Không có giao dịch phù hợp" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Ví</th><th>Loại</th><th>Số tiền</th><th>Trước → Sau</th><th>Trạng thái</th><th>Tham chiếu</th></tr></thead><tbody>{data.data.items.map((item) => <tr key={item.transactionId}><td>{date(item.createdAt)}</td><td><CopyableId id={item.walletId} /></td><td>{transactionTypes[item.type] ?? item.type}</td><td className="tabular-nums">{formatMoney(item.amount)}</td><td className="tabular-nums">{formatMoney(item.balanceBefore)} → {formatMoney(item.balanceAfter)}</td><td><Badge tone={item.status === "Success" ? "green" : "slate"}>{txStatusLabels[item.status] ?? item.status}</Badge></td><td className="mono"><TruncatedText text={item.referenceId ?? "—"} label="Tham chiếu" maxWidth={180} /></td></tr>)}</tbody></table></div>}
      {data.data && paging(page, pageSize, data.data.pagination.totalCount, data.data.pagination.totalPages, setPage, (size) => { setPage(1); setPageSize(size); }, data.loading)}
    </Card>
  </div>;
}

export function LedgerBalancesScreen() { const enabled = useFeature("ledger"); return enabled ? <LedgerBalancesContent /> : <FeatureUnavailable />; }
function LedgerBalancesContent() {
  const [page, setPage] = useState(1); const [walletId, setWalletId] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const data = useApiResource(`finance-balances:${page}:${pageSize}:${walletId}`, (signal) => ledgerService.balances({ page, pageSize, walletId }, signal), { keepPreviousData: true });
  return <div className="page-stack">
    <PageHeading title="Đối soát số dư ví" description="So số dư hiện tại với giao dịch thành công gần nhất." />
    <Card className="card-pad">
      <div className="ops-filters admin-ops-filters">
        <label>Mã ví<input className="field" value={walletId} onChange={(e) => { setWalletId(e.target.value); setPage(1); }} /></label>
      </div>
    </Card>
    <Card>
      {data.loading && !data.data ? <TableSkeleton rows={5} cols={6} label="Đang tải số dư ví…" /> : data.error ? failure(data.error) : !data.data?.items.length ? <NoData title="Không có ví phù hợp" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Ví</th><th>Số dư hiện tại</th><th>Số dư theo giao dịch</th><th>Chênh lệch</th><th>Giao dịch</th><th>Kết quả</th></tr></thead><tbody>{data.data.items.map((item) => <tr key={item.walletId} className={balanceTone(item.difference) === "red" ? "finance-mismatch" : undefined}><td><CopyableId id={item.walletId} /></td><td className="tabular-nums">{formatMoney(item.currentBalance)}</td><td className="tabular-nums">{item.latestSuccessfulBalance == null ? "Chưa có" : formatMoney(item.latestSuccessfulBalance)}</td><td className="tabular-nums">{item.difference == null ? "Chưa kiểm" : formatMoney(item.difference)}</td><td>{item.successfulTransactionCount}</td><td><Badge tone={balanceTone(item.difference)}>{item.difference == null ? "Chưa kiểm" : balanceTone(item.difference) === "green" ? "Khớp" : "Lệch"}</Badge></td></tr>)}</tbody></table></div>}
      {data.data && paging(page, pageSize, data.data.pagination.totalCount, data.data.pagination.totalPages, setPage, (size) => { setPage(1); setPageSize(size); }, data.loading)}
    </Card>
  </div>;
}

export function ReconciliationScreen() { const enabled = useFeature("reconciliation"); return enabled ? <ReconciliationContent /> : <FeatureUnavailable />; }
function ReconciliationContent() {
  const [page, setPage] = useState(1); const [statusFilter, setStatusFilter] = useState(""); const [invariant, setInvariant] = useState(""); const [fromDate, setFromDate] = useState(""); const [toDate, setToDate] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [selected, setSelected] = useState<Finding | null>(null); const [nextStatus, setNextStatus] = useState("Investigating"); const [note, setNote] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [confirm, setConfirm] = useState<"run" | "update" | null>(null);
  const runs = useApiResource("reconciliation-runs", (signal) => ledgerService.runs({ page: 1, pageSize: 10 }, signal));
  const findings = useApiResource(`reconciliation-findings:${page}:${pageSize}:${statusFilter}:${invariant}`, (signal) => ledgerService.findings({ page, pageSize, status: statusFilter, invariantCode: invariant }, signal), { keepPreviousData: true });
  const ledgerStatus = useApiResource("reconciliation-ledger-status", ledgerService.status);
  function askRun(event: FormEvent) { event.preventDefault(); setConfirm("run"); }
  function askUpdate(event: FormEvent) { event.preventDefault(); if (!selected || !note.trim()) return; setConfirm("update"); }
  async function run() { setConfirm(null); setBusy(true); setError(""); try { const result = await ledgerService.startRun({ fromDate: fromDate || undefined, toDate: toDate || undefined }); setNotice(`Đã tạo lần đối soát ${result.id}.`); runs.reload(); findings.reload(); ledgerStatus.reload(); } catch (cause) { setError(describeLookupFailure(cause, "lần đối soát")); } finally { setBusy(false); } }
  async function update() { setConfirm(null); if (!selected || !note.trim()) return; setBusy(true); setError(""); try { await ledgerService.updateFinding(selected.id, nextStatus, note.trim()); setSelected(null); setNotice("Đã cập nhật phát hiện."); findings.reload(); } catch (cause) { setError(describeLookupFailure(cause, "phát hiện")); } finally { setBusy(false); } }
  return <div className="page-stack"><PageHeading title="Đối soát tiền" description="Kiểm tra sai lệch liên dịch vụ. Màn này không thay đổi số dư." />{notice && <p className="form-success" role="status">{notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}<Card className="card-pad"><h2>Lần chạy</h2><form className="ops-filters" onSubmit={askRun}><label>Từ ngày<input className="field" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label><label>Đến ngày<input className="field" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label><button className="button button-primary" disabled={busy}>Chạy đối soát</button></form>{runs.error ? failure(runs.error) : runs.loading ? <p>Đang tải…</p> : !runs.data?.items.length ? <NoData title="Chưa có lần chạy" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Trạng thái</th><th>Phát hiện</th><th>Nguồn không đọc được</th></tr></thead><tbody>{runs.data.items.map((item) => <tr key={item.id}><td>{date(item.createdAt)}</td><td><Badge tone={item.status === "Completed" ? "green" : "slate"}>{runStatusLabels[item.status] ?? item.status}</Badge></td><td>{item.findingCount}</td><td>{item.unavailableSources?.join(", ") || "—"}</td></tr>)}</tbody></table></div>}{ledgerStatus.data && <p>Kiểm sổ bóng: khớp {ledgerStatus.data.matchedCount ?? 0} ví, lệch {ledgerStatus.data.mismatchedCount ?? 0} ví, chưa kiểm {ledgerStatus.data.uncheckedCount ?? 0} ví. {ledgerStatus.data.enabled ? "Sổ bóng đang bật." : "Sổ bóng đang tắt; I10–I12 có thể bị bỏ qua."}</p>}</Card><Card className="card-pad"><h2>Phát hiện</h2><div className="ops-filters"><label>Bất biến<input className="field" placeholder="Ví dụ I10" value={invariant} onChange={(e) => { setInvariant(e.target.value); setPage(1); }} /></label><label>Trạng thái<select className="select-field" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}><option value="">Tất cả</option>{Object.entries(findingStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>{findings.error ? failure(findings.error) : findings.loading && !findings.data ? <p role="status">Đang tải…</p> : !findings.data?.items.length ? <NoData title="Không có phát hiện phù hợp" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Bất biến</th><th>Mức độ</th><th>Trạng thái</th><th>Tham chiếu</th></tr></thead><tbody>{findings.data.items.map((item) => <tr key={item.id} {...clickableRowProps(() => { setSelected(item); setNote(""); setNextStatus(item.status); }, "Nhấn để xem chi tiết phát hiện")}><td>{date(item.createdAt)}</td><td>{findingLabel(item.invariantCode)}</td><td>{severityLabels[item.severity] ?? item.severity}</td><td>{findingStatus[item.status] ?? item.status}</td><td className="mono"><TruncatedText text={item.referenceId ?? "—"} label="Tham chiếu" maxWidth={180} /></td></tr>)}</tbody></table></div>}{findings.data && paging(page, pageSize, findings.data.pagination.totalCount, findings.data.pagination.totalPages, setPage, (size) => { setPage(1); setPageSize(size); }, findings.loading)}</Card>{selected && <Card className="card-pad"><h2>Phát hiện {selected.id}</h2><div className="grid-2"><div><strong>Mong đợi</strong><p className="mono">{String(selected.expectedValue ?? "Chưa có")}</p></div><div><strong>Thực tế</strong><p className="mono">{String(selected.actualValue ?? "Chưa có")}</p></div></div><p>Nguồn: {selected.source ?? "Chưa xác định"}</p><form onSubmit={askUpdate}><label>Trạng thái<select className="select-field" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>{Object.entries(findingStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Ghi chú bắt buộc<textarea className="field" required value={note} onChange={(e) => setNote(e.target.value)} /></label><div className="action-row"><button className="button button-primary" disabled={busy || !note.trim()}>Lưu trạng thái</button><button type="button" className="button button-secondary" onClick={() => setSelected(null)}>Đóng</button></div></form></Card>}<ConfirmDialog open={confirm !== null} title={confirm === "update" ? `Chuyển phát hiện sang ${findingStatus[nextStatus]}?` : "Chạy đối soát trên khoảng thời gian đã chọn?"} confirmLabel={confirm === "update" ? "Lưu trạng thái" : "Chạy đối soát"} cancelLabel="Hủy" busy={busy} onConfirm={() => void (confirm === "update" ? update() : run())} onClose={() => setConfirm(null)} /></div>;
}

export function JournalScreen() { const enabled = useFeature("ledger"); return enabled ? <JournalContent /> : <FeatureUnavailable />; }

"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyableId } from "@/components/ui/CopyableId";
import { AdminPagination, Badge, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { OrderCashFlowPanel } from "./OrderCashFlowPanel";
import { LedgerControlPanel } from "./LedgerControlPanel";
import { ledgerService } from "./ledger.service";
import "./journal.css";

const accountNames: Record<string, string> = {
  WALLET: "Số dư ví",
  EXTERNAL_GATEWAY: "Cổng thanh toán",
  ORDER_ESCROW: "Tiền giữ cho đơn hàng",
  AUCTION_ESCROW: "Tiền giữ cho đấu giá",
  AUCTION_FORFEIT: "Tiền cọc đấu giá bị giữ lại",
  PLATFORM_REVENUE: "Phí nền tảng",
  PLATFORM_SUBSIDY: "Trợ giá nền tảng",
  BANK_WITHDRAWAL: "Rút về ngân hàng",
  ADJUSTMENTS: "Điều chỉnh số dư",
  TRANSFER_CLEARING: "Chuyển tiền giữa các ví",
  REFUND_FUND_FUNDING: "Nạp quỹ hoàn tiền",
  REFUND_FUND_CLEARING: "Thanh toán qua quỹ hoàn tiền",
  SUSPENSE: "Chờ phân loại",
  OPENING_BALANCE: "Số dư đầu kỳ",
};

const walletReasons: Record<string, string> = {
  "The epoch has no opening event.": "Thiếu bút toán đầu kỳ.",
  "The opening event is still being posted.": "Bút toán đầu kỳ đang chờ ghi.",
  "The sequence has a gap, so the order cannot be proven.": "Thiếu dòng trong chuỗi ghi sổ.",
};
const walletResults: Record<string, string> = { Matched: "Khớp", Mismatched: "Có chênh lệch", Unchecked: "Chưa kết luận" };
function walletReasonText(reason: string): string {
  if (walletReasons[reason]) return walletReasons[reason];
  return /^[\x20-\x7E]+$/.test(reason.trim()) ? "Chưa xác minh được trình tự bút toán." : reason;
}

export function JournalContent() {
  const [auditOpen, setAuditOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [transactionId, setTransactionId] = useState("");
  const status = useApiResource(auditOpen ? "ledger-status" : null, ledgerService.status);
  const trial = useApiResource(auditOpen ? "trial-balance" : null, ledgerService.trialBalance);
  const journal = useApiResource(auditOpen ? `journal:${transactionId}:${page}:${pageSize}` : null, (signal) => ledgerService.journal({ transactionId, page, pageSize }, signal), { keepPreviousData: true });
  const balance = trial.data;
  const journalPage = journal.data;

  function reload() {
    status.reload();
    trial.reload();
    journal.reload();
  }

  return <div className="page-stack">
    <PageHeading title="Sổ cái tài chính" description="Theo dõi tiền người mua thanh toán, tiền giữ hộ, quyết toán và chi GHN giả lập." />
    <OrderCashFlowPanel />
    <details className="journal-details" onToggle={(event) => setAuditOpen(event.currentTarget.open)}>
        <summary>Đối chiếu bút toán và số dư ví</summary>
        <div className="page-stack">
          <Card className="card-pad">
            <h2>Tổng Nợ và Có</h2>
            <p>Nợ và Có là hai bên hạch toán của bút toán. Các tổng này dùng để kiểm tra ghi sổ và có thể gồm nhiều lần ghi cho cùng một dòng tiền.</p>
            {trial.error ? <ErrorState cause={trial.error} operation="read" onRetry={trial.reload} />
              : trial.loading ? <p role="status">Đang tải tổng tiền…</p>
              : balance?.accounts.length ? <>
                <dl className="journal-metrics">
                  <div><dt>Tổng ghi Nợ</dt><dd>{formatMoney(balance.totalDebit)}</dd></div>
                  <div><dt>Tổng ghi Có</dt><dd>{formatMoney(balance.totalCredit)}</dd></div>
                  <div><dt>Chênh lệch Nợ/Có</dt><dd>{formatMoney(Math.abs(balance.totalDebit - balance.totalCredit))}</dd></div>
                </dl>
                <Badge tone={balance.balanced ? "green" : "red"}>{balance.balanced ? "Tổng Nợ và Có khớp" : "Tổng Nợ và Có lệch"}</Badge>
              </> : <NoData title="Chưa có bút toán" />}
          </Card>
          <LedgerControlPanel status={status} onChange={reload} />
          {status.data && !status.loading && !status.error && <Card className="card-pad">
            <h2>Đối chiếu số dư ví</h2>
            <p>Chỉ tính các ví đã được sổ theo dõi. Số dư được so tại lần ghi sổ liền mạch gần nhất.</p>
            <dl className="journal-metrics">
              <div><dt>Ví khớp</dt><dd>{status.data.matchedCount ?? "—"}</dd></div>
              <div><dt>Ví có chênh lệch</dt><dd>{status.data.mismatchedCount ?? "—"}</dd></div>
              <div><dt>Ví chưa kết luận</dt><dd>{status.data.uncheckedCount ?? "—"}</dd></div>
            </dl>
            {!!status.data.wallets?.length && <details>
              <summary>Xem từng ví</summary>
              <div className="table-scroll"><table className="data-table">
                <thead><tr><th>Ví</th><th>Kết quả</th><th>Giao dịch cũ chưa ghi</th><th>Chờ ghi</th><th>Ghi lỗi</th></tr></thead>
                <tbody>{status.data.wallets.map((wallet) => <tr key={wallet.walletId}>
                  <td><CopyableId id={wallet.walletId} /></td>
                  <td>
                    {walletResults[wallet.i10Result] ?? wallet.i10Result}
                    {wallet.i10Reason && <div>{walletReasonText(wallet.i10Reason)}</div>}
                  </td>
                  <td>{wallet.historyMissingCount}</td><td>{wallet.livePendingCount}</td><td>{wallet.liveFailedCount}</td>
                </tr>)}</tbody>
              </table></div>
            </details>}
            <Link href={ROUTES.admin.reconciliation}>Xem đối soát tiền</Link>
          </Card>}
          <Card className="card-pad">
            <h2>Các dòng bút toán</h2>
            <form className="ops-filters" onSubmit={(event) => {
              event.preventDefault();
              const filter = new FormData(event.currentTarget).get("transactionId");
              setTransactionId(typeof filter === "string" ? filter.trim() : "");
              setPage(1);
            }}>
              <label>Mã giao dịch ví<input className="field" name="transactionId" defaultValue={transactionId} /></label>
              <button className="button button-secondary">Lọc bút toán</button>
            </form>
            {journal.error ? <ErrorState cause={journal.error} operation="read" onRetry={journal.reload} />
              : journal.loading && !journalPage ? <p role="status">Đang tải bút toán…</p>
              : !journalPage?.items.length ? <NoData title={transactionId ? "Không tìm thấy dòng bút toán cho giao dịch này" : "Chưa có bút toán"} />
              : <div className="table-scroll"><table className="data-table">
                <thead><tr><th>Giao dịch ví</th><th>Tài khoản</th><th>Ghi Nợ</th><th>Ghi Có</th><th>Thời điểm</th></tr></thead>
                <tbody>{journalPage.items.map((row) => <tr key={row.id}>
                  <td>{row.transactionId ? <CopyableId id={row.transactionId} /> : "—"}</td>
                  <td title={row.account}>{accountNames[row.account] ?? row.account}</td>
                  <td>{formatMoney(row.debit)}</td><td>{formatMoney(row.credit)}</td>
                  <td>{formatDateTimeVN(row.createdAt)}</td>
                </tr>)}</tbody>
              </table></div>}
            {journalPage && <AdminPagination
              page={page} pageSize={pageSize} totalItems={journalPage.pagination.totalCount}
              totalPages={journalPage.pagination.totalPages} loading={journal.loading} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} itemLabel="dòng" />}
          </Card>
        </div>
      </details>
  </div>;
}

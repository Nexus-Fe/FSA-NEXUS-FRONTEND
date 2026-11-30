"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyableId } from "@/components/ui/CopyableId";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { AdminPagination, Badge, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { subOrderRevenueService } from "../finance/suborder-revenue.service";
import { LedgerControlPanel } from "./LedgerControlPanel";
import { ledgerService, type TrialBalance } from "./ledger.service";
import "./journal.css";

const views = [
  { value: "overview", label: "Tổng quan" },
  { value: "chart", label: "Biểu đồ" },
] as const;

const sides = [
  { value: "totalDebit", label: "Ghi Nợ" },
  { value: "totalCredit", label: "Ghi Có" },
] as const;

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

const pageSize = 20;
const walletReasons: Record<string, string> = {
  "The epoch has no opening event.": "Thiếu bút toán đầu kỳ.",
  "The opening event is still being posted.": "Bút toán đầu kỳ đang chờ ghi.",
  "The sequence has a gap, so the order cannot be proven.": "Thiếu dòng trong chuỗi ghi sổ.",
};
const walletResults: Record<string, string> = { Matched: "Khớp", Mismatched: "Có chênh lệch", Unchecked: "Chưa kết luận" };

function JournalChart({ balance }: { balance: TrialBalance }) {
  const [side, setSide] = useState<(typeof sides)[number]["value"]>("totalDebit");
  const accounts = [...balance.accounts].sort((a, b) => b[side] - a[side]);
  const max = accounts[0]?.[side] ?? 0;

  return <Card className="card-pad">
    <h2>Nợ và Có theo tài khoản</h2>
    <p>Tổng phát sinh từ trước đến nay của các dòng đã ghi sổ. Các số này gồm cả bút toán đầu kỳ và ghi bù.</p>
    <FluidChoiceBar options={sides} value={side} onChange={setSide} ariaLabel="Bên hạch toán" mode="filter" compact />
    <p className="journal-chart-total">{formatMoney(balance[side])}</p>
    <ul className="journal-chart">
      {accounts.map((row) => <li key={row.account}>
        <div className="journal-chart-label">
          <span title={row.account}>{accountNames[row.account] ?? row.account}</span>
          <strong>{formatMoney(row[side])}</strong>
        </div>
        <div className="journal-chart-track" aria-hidden="true">
          <div style={{ width: `${max > 0 ? (row[side] / max) * 100 : 0}%` }} />
        </div>
      </li>)}
    </ul>
  </Card>;
}

export function JournalContent() {
  const [view, setView] = useState<(typeof views)[number]["value"]>("overview");
  const [page, setPage] = useState(1);
  const [transactionId, setTransactionId] = useState("");
  const status = useApiResource("ledger-status", ledgerService.status);
  const trial = useApiResource("trial-balance", ledgerService.trialBalance);
  const journal = useApiResource(`journal:${transactionId}:${page}`, (signal) => ledgerService.journal({ transactionId, page, pageSize }, signal));
  const orders = useApiResource("ledger-order-finance", (signal) => subOrderRevenueService.getRevenueSummary({}, signal));
  const platform = useApiResource("ledger-platform-fees", (signal) => subOrderRevenueService.getPlatformRevenue({ pageSize: 1 }, signal));
  const balance = trial.data;
  const metrics = [
    { key: "seller", label: "Đã trả người bán", amount: orders.data?.settledSellerWalletAmount, resource: orders, hint: "Đơn con đã hoàn tất và quyết toán qua ví.", href: ROUTES.admin.subOrders },
    { key: "fee", label: "Phí đã ghi có vào ví sàn", amount: platform.data?.allTimeCreditedAmount, resource: platform, hint: platform.data && !platform.data.systemWalletId
      ? "Wallet chưa có ví doanh thu sàn."
      : "Chỉ tính các giao dịch phí đã ghi có thành công.", href: ROUTES.admin.subOrders },
    {
      key: "voucher", label: "Tiền giảm từ voucher sàn", amount: orders.data?.platformVoucherDiscountAmount, resource: orders,
      hint: orders.data?.platformVoucherBuyerCount != null && orders.data.platformVoucherUseCount != null
        ? `${orders.data.platformVoucherBuyerCount.toLocaleString("vi-VN")} người dùng · ${orders.data.platformVoucherUseCount.toLocaleString("vi-VN")} lượt dùng`
        : "Chỉ tính các lượt đã dùng và chưa bị hủy.", href: ROUTES.admin.coupons,
    },
  ];
  const chartMax = Math.max(1, ...metrics.map((metric) => metric.resource.error ? 0 : metric.amount ?? 0));
  const journalPage = journal.data;

  function reload() {
    status.reload();
    trial.reload();
    journal.reload();
  }

  return <div className="page-stack">
    <div className="journal-heading">
      <PageHeading title="Sổ cái tài chính" description="Theo dõi tiền trả người bán, phí sàn đã nhận và ưu đãi từ voucher sàn." />
      <div className="action-row">
        <span className="journal-period">Toàn thời gian</span>
        <button type="button" className="button button-secondary" onClick={() => {
          orders.reload();
          platform.reload();
          reload();
        }}>Làm mới số liệu</button>
      </div>
    </div>
    <div className="journal-nav"><FluidChoiceBar options={views} value={view} onChange={setView} ariaLabel="Mục sổ cái" compact /></div>
    {view === "chart" ? <section className="page-stack" role="tabpanel" aria-label="Biểu đồ">
      <Card className="card-pad journal-activity">
        <h2>Các khoản tiền trên sàn</h2>
        <p>So sánh quy mô từng khoản bằng đồng Việt Nam. Mỗi khoản có nguồn dữ liệu riêng.</p>
        <ul className="journal-chart">
          {metrics.map(({ key, label, amount, resource }) => <li key={key} data-metric={key}>
            <div className="journal-chart-label"><span>{label}</span><strong>
              {resource.loading ? "Đang tải…" : resource.error || amount == null ? "Chưa có dữ liệu" : formatMoney(amount)}
            </strong></div>
            {!resource.loading && !resource.error && amount != null && <div className="journal-chart-track" aria-hidden="true">
              <div style={{ width: `${amount / chartMax * 100}%` }} />
            </div>}
          </li>)}
        </ul>
      </Card>
      <details className="journal-details">
        <summary>Xem biểu đồ Nợ và Có theo tài khoản</summary>
        {trial.error ? <ErrorState cause={trial.error} operation="read" onRetry={trial.reload} />
          : trial.loading ? <p role="status">Đang tải biểu đồ…</p>
          : balance?.accounts.length ? <JournalChart balance={balance} />
          : <NoData title="Chưa có bút toán để vẽ biểu đồ" />}
      </details>
    </section> : <section className="page-stack" role="tabpanel" aria-label="Tổng quan">
      <div className="journal-overview">
        {metrics.map(({ key, label, amount, hint, resource, href }) => <Card key={key} className="journal-kpi">
          <div data-metric={key}>
            <h2>{label}</h2>
            {resource.error ? <ErrorState cause={resource.error} operation="read" onRetry={resource.reload} />
              : <p className="journal-kpi-amount">{resource.loading ? "Đang tải…" : amount == null ? "Chưa có dữ liệu" : formatMoney(amount)}</p>}
            <p className="journal-kpi-hint">{hint}</p>
            <Link href={href}>{key === "voucher" ? "Xem mã giảm giá" : "Xem quyết toán"}</Link>
          </div>
        </Card>)}
      </div>
      <details className="journal-details">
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
                    {wallet.i10Reason && <div>{walletReasons[wallet.i10Reason] ?? wallet.i10Reason}</div>}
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
              : journal.loading ? <p role="status">Đang tải bút toán…</p>
              : !journalPage?.items.length ? <NoData title={transactionId ? "Không tìm thấy dòng bút toán cho giao dịch này" : "Chưa có bút toán"} />
              : <div className="table-scroll"><table className="data-table">
                <thead><tr><th>Giao dịch ví</th><th>Tài khoản</th><th>Ghi Nợ</th><th>Ghi Có</th><th>Thời điểm</th></tr></thead>
                <tbody>{journalPage.items.map((row) => <tr key={row.id}>
                  <td>{row.transactionId ? <CopyableId id={row.transactionId} /> : "—"}</td>
                  <td title={row.account}>{accountNames[row.account] ?? row.account}</td>
                  <td>{formatMoney(row.debit)}</td><td>{formatMoney(row.credit)}</td>
                  <td>{new Date(row.createdAt).toLocaleString("vi-VN")}</td>
                </tr>)}</tbody>
              </table></div>}
            {journalPage && journalPage.pagination.totalPages > 1 && <AdminPagination
              page={page} pageSize={pageSize} totalItems={journalPage.pagination.totalCount}
              totalPages={journalPage.pagination.totalPages} onPageChange={setPage} itemLabel="dòng" />}
          </Card>
        </div>
      </details>
    </section>}
  </div>;
}

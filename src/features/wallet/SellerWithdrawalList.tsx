"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminPagination, Badge, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { RowActionsMenu } from "@/components/ui/RowActionsMenu";
import { SelectBox } from "@/components/ui/SelectBox";
import { ROUTES } from "@/constants/routes";
import { clearApiResourceCache, useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { canCancelWithdrawal, WITHDRAWAL_STATUS_ORDER, withdrawalService, withdrawalStatus } from "./services/withdrawal.service";
import type { WithdrawalSummary } from "./types";
import { transactionDate } from "./WalletScreen";
import "../seller/seller-portal.css";

export function SellerWithdrawalList() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [detailTarget, setDetailTarget] = useState<WithdrawalSummary | null>(null);
  const [reportUnavailable, setReportUnavailable] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<{ id: string; amount: number } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState("");
  const [cancelError, setCancelError] = useState("");
  const requests = useApiResource(
    `seller-withdrawals:${page}:${pageSize}:${statusFilter}:${oldestFirst}`,
    (signal) => withdrawalService.mine(page, pageSize, statusFilter || undefined, signal, oldestFirst),
    { keepPreviousData: true },
  );

  async function confirmCancel() {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    setCancelMessage("");
    setCancelError("");
    try {
      await withdrawalService.cancel(cancelTarget.id);
      clearApiResourceCache("seller-wallet-balance");
      clearApiResourceCache("seller-wallet-transactions");
      setCancelMessage("Đã hủy yêu cầu rút. Tiền đã trả lại số dư khả dụng.");
      setPage(1);
    } catch (cause) {
      setCancelError(formatError(describeError(cause, { operation: "write" })));
    } finally {
      setCancelling(false);
      setCancelTarget(null);
      requests.reload();
    }
  }

  return <>
    <PageHeading title="Lệnh rút tiền" />
    <div className="action-row seller-withdrawal-tools">
      <Link className="button button-secondary" href={ROUTES.seller.wallet}>Về trang ví</Link>
      <SelectBox ariaLabel="Sắp xếp theo thời gian gửi" value={oldestFirst ? "oldest" : "newest"}
        options={[{ value: "newest", label: "Mới nhất trước" }, { value: "oldest", label: "Cũ nhất trước" }]}
        onChange={(value) => { setOldestFirst(value === "oldest"); setPage(1); }} />
    </div>
    <FluidChoiceBar
      mode="filter"
      ariaLabel="Lọc yêu cầu rút theo trạng thái"
      options={[{ value: "", label: "Tất cả" }, ...WITHDRAWAL_STATUS_ORDER.map((s) => ({ value: s, label: withdrawalStatus(s).label }))]}
      value={statusFilter}
      onChange={(next) => { setStatusFilter(next); setPage(1); }}
    />
    {cancelMessage && <Notice tone="success" role="status">{cancelMessage}</Notice>}
    {cancelError && <Notice tone="danger" role="alert">{cancelError}</Notice>}
    {requests.error && <ErrorState cause={requests.error} onRetry={requests.reload} />}
    {requests.loading && !requests.data ? <LoadingState label="Đang tải yêu cầu rút…" /> : requests.data?.items.length ? <Card>
      <div className="table-scroll"><table className="data-table seller-withdrawal-table"><thead><tr><th>Gửi lúc</th><th>Cập nhật lúc</th><th>Số tiền</th><th>Tài khoản nhận</th><th>Trạng thái</th><th>Ghi chú</th><th>Thao tác</th></tr></thead><tbody>
        {requests.data.items.map((item) => {
          const status = withdrawalStatus(item.status);
          return <tr key={item.withdrawalId}>
            <td>{transactionDate(item.createdAt)}</td>
            <td>{item.processedAt ? transactionDate(item.processedAt) : "—"}</td>
            <td>{formatMoney(item.amount)}</td>
            <td>{item.bankName} · {item.maskedAccountNumber}<br /><small>{item.accountHolderName}</small></td>
            <td><Badge tone={status.tone}>{status.label}</Badge></td>
            <td>{item.statusReason ? <>Lý do: {item.statusReason}</> : status.hint}{item.completedAt && <><br /><small>Chuyển lúc {transactionDate(item.completedAt)}</small></>}</td>
            <td><RowActionsMenu
              ariaLabel={`Thao tác lệnh rút ${item.withdrawalId}`}
              primary={{ label: "Chi tiết", onClick: () => { setReportUnavailable(false); setDetailTarget(item); } }}
              items={canCancelWithdrawal(item.status) ? [{
                label: "Hủy yêu cầu", danger: true, disabled: cancelling,
                onClick: () => setCancelTarget({ id: item.withdrawalId, amount: item.amount }),
              }] : []}
            /></td>
          </tr>;
        })}
      </tbody></table></div>
      <AdminPagination
        page={requests.data.pagination.pageIndex}
        pageSize={requests.data.pagination.pageSize}
        totalItems={requests.data.pagination.totalCount}
        totalPages={requests.data.pagination.totalPages}
        loading={requests.loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
        itemLabel="yêu cầu"
      />
    </Card> : !requests.error && <NoData title="Bạn chưa có yêu cầu rút nào." />}
    <Modal open={detailTarget !== null} title="Chi tiết yêu cầu rút tiền" onClose={() => setDetailTarget(null)}>
      {detailTarget && (() => {
        const st = withdrawalStatus(detailTarget.status);
        return <div className="auth-fields">
          <div className="info-row"><span>Mã yêu cầu</span><strong className="mono">{detailTarget.withdrawalId}</strong></div>
          <div className="info-row"><span>Trạng thái</span><Badge tone={st.tone}>{st.label}</Badge></div>
          <div className="info-row"><span>Số tiền</span><strong>{formatMoney(detailTarget.amount)}</strong></div>
          <div className="info-row"><span>Ngân hàng</span><strong>{detailTarget.bankName} · {detailTarget.maskedAccountNumber}</strong></div>
          <div className="info-row"><span>Chủ tài khoản</span><strong>{detailTarget.accountHolderName}</strong></div>
          <div className="info-row"><span>Gửi lúc</span><strong>{transactionDate(detailTarget.createdAt)}</strong></div>
          {detailTarget.processedAt && <div className="info-row"><span>Cập nhật lúc</span><strong>{transactionDate(detailTarget.processedAt)}</strong></div>}
          {detailTarget.completedAt && <div className="info-row"><span>Hoàn tất lúc</span><strong>{transactionDate(detailTarget.completedAt)}</strong></div>}
          <Notice>{detailTarget.statusReason ? `Lý do / Ghi chú: ${detailTarget.statusReason}` : st.hint}</Notice>
          <div><button type="button" className="button button-secondary" onClick={() => setReportUnavailable(true)}>Báo cáo</button></div>
          {reportUnavailable && <Notice tone="danger" role="alert">Chức năng báo cáo chưa được hỗ trợ và đang được phát triển.</Notice>}
        </div>;
      })()}
    </Modal>
    <Modal open={cancelTarget !== null} title="Hủy yêu cầu rút tiền?" size="sm" tone="danger" busy={cancelling} onClose={() => setCancelTarget(null)}
      footer={<><button type="button" className="button button-secondary" disabled={cancelling} onClick={() => setCancelTarget(null)}>Giữ yêu cầu</button><button type="button" className="button button-danger" disabled={cancelling} onClick={() => void confirmCancel()}>{cancelling ? "Đang hủy…" : "Hủy yêu cầu"}</button></>}>
      <p>{cancelTarget ? `Yêu cầu rút ${formatMoney(cancelTarget.amount)} sẽ bị hủy và số tiền sẽ trở lại số dư khả dụng.` : ""}</p>
    </Modal>
  </>;
}

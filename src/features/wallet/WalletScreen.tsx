"use client";

import Link from "next/link";
import { Card, NoData, PageHeading, SectionHeading, Badge } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { semanticStatusTone } from "@/lib/status-labels";
import { walletService } from "./services/wallet.service";
import { transactionTypeLabel } from "./transaction-display";
import { WalletHistoryCells, WalletHistoryHeaders } from "./WalletHistoryCells";
import { walletHistoryDisplay } from "./wallet-history-display";

function formatTransactionNote(note?: string | null): string {
  if (!note) return "—";
  const trimmed = note.trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === "sub-order payout released to seller") return "Giải ngân tiền đơn hàng cho người bán";
  if (normalized === "order payment" || normalized === "direct order payment") return "Thanh toán đơn hàng";
  if (normalized === "auction deposit hold") return "Giữ cọc tham gia đấu giá";
  if (normalized === "auction deposit release") return "Hoàn cọc đấu giá";
  return trimmed;
}

export function transactionType(type: string): string {
  return transactionTypeLabel(type);
}

export function transactionStatus(status: string): string {
  return (
    {
      PENDING: "Đang xử lý",
      SUCCESS: "Thành công",
      COMPLETED: "Hoàn tất",
      FAILED: "Thất bại",
      CANCELLED: "Đã hủy",
    } as Record<string, string>
  )[status.toUpperCase()] ?? status;
}

export function transactionDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date)
    : "Chưa có dữ liệu";
}

export function WalletScreen() {
  const balance = useApiResource(
    "buyer-wallet-balance",
    (signal) => walletService.getBalance(signal),
  );
  const transactions = useApiResource(
    "buyer-wallet-transactions",
    (signal) => walletService.getTransactions(signal).then((response) => response.items),
  );
  const topups = useApiResource("buyer-pending-topups", (signal) => walletService.topups(1, 10, signal));
  const holds = useApiResource("buyer-auction-holds", (signal) => walletService.getHolds(signal));
  const pendingTopups = topups.data?.items.filter((item) => item.status.toUpperCase() === "PENDING") ?? [];
  const isReady = balance.data?.status?.toUpperCase() === "ACTIVE";

  return (
    <div className="color-indigo">
      <PageHeading title="Ví & lịch sử giao dịch" />

      <Card className="card-pad wallet-status">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "20px", flexWrap: "wrap", width: "100%" }}>
          <div>
            <h2>{balance.data && balance.data.lockedBalance > 0 ? "Số dư khả dụng" : "Số dư ví"}</h2>
            {balance.error && <ErrorState title="Không tải được số dư" cause={balance.error} onRetry={balance.reload} />}
            {balance.loading ? (
              <LoadingState rows={2} label="Đang kiểm tra ví…" />
            ) : balance.data ? (
              <>
                <strong className="wallet-balance">{formatMoney(balance.data.availableBalance)}</strong>
                <p className="status-note">
                  Tổng số dư: <strong>{formatMoney(balance.data.balance)}</strong> · Đang giữ cọc: <strong>{formatMoney(balance.data.lockedBalance)}</strong>
                </p>
                <p className="status-note">
                  Ví {isReady ? "đã sẵn sàng" : `đang ở trạng thái ${balance.data.status}`}
                  {" · mã "}{balance.data.walletId}
                </p>
              </>
            ) : (
              !balance.error && <NoData title="Chưa xác nhận được ví" />
            )}
          </div>
          <div className="action-row wallet-actions" style={{ margin: 0, alignSelf: "center" }}>
            <Link className="button button-primary" href={ROUTES.buyer.topUp}>Nạp tiền vào ví</Link>
            <Link className="button button-secondary" href={ROUTES.buyer.topUps}>Lịch sử nạp tiền</Link>
          </div>
        </div>
      </Card>

      <div className="split split-even" style={{ marginTop: 18, marginBottom: 18 }}>
        <Card className="card-pad wallet-pending-topups" style={{ margin: 0 }}><div className="section-heading"><div><h2>Cọc đấu giá đang giữ</h2><p>Số tiền được tạm giữ khi bạn đặt giá đấu giá. Khoản này sẽ được mở lại nếu bạn không thắng.</p></div></div>
          {holds.error ? <ErrorState title="Không tải được danh sách cọc" cause={holds.error} onRetry={holds.reload} /> : holds.loading ? <LoadingState rows={2} label="Đang tải tiền cọc…" /> : holds.data?.items.length ? <ul className="wallet-pending-list">{holds.data.items.map((hold) => <li key={hold.holdId}><Link href={ROUTES.auction.room(hold.auctionId)}>Phiên đấu giá {hold.auctionId.slice(0, 8)}</Link><strong>{formatMoney(hold.amount)}</strong><Badge tone="amber">Đang giữ</Badge></li>)}</ul> : <p>Hiện không có khoản cọc nào đang giữ.</p>}
        </Card>

        <Card className="card-pad wallet-pending-topups" style={{ margin: 0 }}><div className="section-heading"><div><h2>Lượt nạp đang chờ</h2><p>Các khoản nạp tiền đang chờ cổng thanh toán xác nhận.</p></div><Link href={ROUTES.buyer.topUps}>Xem tất cả lượt nạp</Link></div>
          {topups.error ? <ErrorState title="Không tải được lượt nạp" cause={topups.error} onRetry={topups.reload} /> : topups.loading ? <LoadingState rows={2} label="Đang tải lượt nạp…" /> : pendingTopups.length ? <ul className="wallet-pending-list">{pendingTopups.map((item) => <li key={item.transactionId}><span><Link href={ROUTES.buyer.topUpDetail(item.transactionId)}>{formatMoney(item.amount)}</Link>{item.createdAt && <small className="wallet-row-time"> · {new Date(item.createdAt).toLocaleString("vi-VN")}</small>}</span><Badge tone="amber">Đang xác nhận</Badge></li>)}</ul> : <p>Hiện không có lượt nạp nào đang chờ xử lý.</p>}
        </Card>
      </div>

      <SectionHeading title="10 giao dịch gần nhất" />
      {transactions.error && <ErrorState title="Không tải được lịch sử" cause={transactions.error} onRetry={transactions.reload} />}

      {transactions.loading ? (
        <LoadingState label="Đang tải lịch sử…" />
      ) : transactions.data?.length ? (
        <Card>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Loại giao dịch</th>
                  <th>Nội dung</th>
                  <WalletHistoryHeaders />
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {transactions.data.map((transaction) => {
                  const entry = walletHistoryDisplay(transaction);

                  return (
                    <tr key={transaction.id}>
                      <td>{transactionDate(transaction.createdAt)}</td>
                      <td>{entry.purpose}</td>
                      <td>{formatTransactionNote(transaction.note)}</td>
                      <WalletHistoryCells entry={entry} />
                      <td>
                        <Badge tone={semanticStatusTone(transaction.status)}>
                          {transactionStatus(transaction.status)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        !transactions.error && <NoData title="Chưa có giao dịch" />
      )}

    </div>
  );
}

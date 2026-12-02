"use client";

import { useEffect, useState } from "react";
import { Badge, Card, NoData } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";
import { SelectBox } from "@/components/ui/SelectBox";
import { formatMoney } from "@/lib/presentation";
import { useApiResource } from "@/lib/api/use-api-resource";
import { dateText, PaginationBar } from "./AuctionPages";
import { sellerAuctionService, type SellerAuctionParticipant } from "./services/seller-auction.service";

export type BidderFilter = { bidKey: string; displayName: string };

export function DepositLabel({ bidder }: { bidder?: SellerAuctionParticipant }) {
  if (!bidder?.depositStatus) return <>—</>;
  const names: Record<string, string> = {
    authorized: "Đang giữ", captured: bidder.depositPurpose === "Forfeit" ? "Đã thu do vi phạm" : "Đã thu",
    released: "Đã giải tỏa", refunded: "Đã hoàn", pending: "Chờ xác nhận", failed: "Thất bại", expired: "Hết hạn",
  };
  return <>{formatMoney(bidder.depositAmount)} · {names[bidder.depositStatus.toLowerCase()] ?? bidder.depositStatus}
    {bidder.depositRate != null && <small> · {bidder.depositRate}%</small>}</>;
}

export function SellerAuctionRank({ auctionId, refreshSignal, onBidder }: { auctionId: string; refreshSignal?: number; onBidder: (value: BidderFilter) => void }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const rank = useApiResource(`seller-auction-rank:${auctionId}:${page}:${pageSize}`, (signal) => sellerAuctionService.participants(auctionId, page, signal, undefined, pageSize), { keepPreviousData: true });
  const reloadRank = rank.reload;
  useEffect(() => {
    if (refreshSignal && refreshSignal > 0) reloadRank();
  }, [refreshSignal, reloadRank]);
  if (rank.error) return <ErrorState cause={rank.error} onRetry={rank.reload} />;
  if (rank.loading && !rank.data) return <LoadingState label="Đang tải bảng xếp hạng…" />;
  if (!rank.data?.items.length) return <NoData title="Chưa có người đặt giá hợp lệ" />;

  return <Card>
    <div className="table-scroll"><table className="data-table">
      <thead><tr><th>Hạng</th><th>Người đặt</th><th>Giá cao nhất</th><th>Lượt hợp lệ</th><th>Uy tín</th><th>Cọc</th></tr></thead>
      <tbody>{rank.data.items.map((bidder) => <tr key={bidder.bidKey}>
        <td><span className={`seller-auction-rank rank-${bidder.rank}`} aria-label={`Hạng ${bidder.rank}`}>
          {bidder.rank === 1 && <span aria-hidden="true">♛</span>}
          {bidder.rank === 2 && <Icon name="trophy" size={16} />}
          {bidder.rank === 3 && <Icon name="shield" size={16} />}
          {bidder.rank}
        </span></td>
        <td><button type="button" className="seller-auction-link" onClick={() => onBidder(bidder)}>{bidder.displayName}</button></td>
        <td className="tabular-nums">{formatMoney(bidder.highestAmount)}</td>
        <td>{bidder.bidCount}</td><td>{bidder.reputation ?? "—"}</td><td><DepositLabel bidder={bidder} /></td>
      </tr>)}</tbody>
    </table></div>
    <PaginationBar pagination={rank.data.pagination} page={page} setPage={setPage} loading={rank.loading} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
  </Card>;
}

export function SellerAuctionBidHistory({ auctionId, filter, refreshSignal, onClear }: {
  auctionId: string;
  filter: BidderFilter | null;
  refreshSignal?: number;
  onClear?: () => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [oldestFirst, setOldestFirst] = useState(false);
  const bids = useApiResource(`seller-auction-bids:${auctionId}:${filter?.bidKey ?? ""}:${oldestFirst}:${page}:${pageSize}`,
    (signal) => sellerAuctionService.bids(auctionId, page, oldestFirst, filter?.bidKey, signal, pageSize), { keepPreviousData: true });
  const reloadBids = bids.reload;
  useEffect(() => {
    if (refreshSignal && refreshSignal > 0) reloadBids();
  }, [refreshSignal, reloadBids]);

  function reload() {
    setPage(1);
    onClear?.();
    bids.reload();
  }

  return <div className="page-stack">
    <div className="action-row">
      {filter && <Badge tone="indigo">{filter.displayName}</Badge>}
      <SelectBox ariaLabel="Sắp xếp thời gian đặt giá" value={oldestFirst ? "oldest" : "newest"}
        options={[{ value: "newest", label: "Mới nhất trước" }, { value: "oldest", label: "Cũ nhất trước" }]}
        onChange={(value) => { setPage(1); setOldestFirst(value === "oldest"); }} />
      <button type="button" className="button button-secondary" onClick={reload}>Làm mới</button>
    </div>
    {bids.error && <ErrorState cause={bids.error} onRetry={bids.reload} />}
    {bids.loading && !bids.data ? <LoadingState label="Đang tải lịch sử đặt giá…" /> : bids.data?.items.length ? <Card>
      <div className="table-scroll"><table className="data-table">
        <thead><tr><th>Đặt lúc</th><th>Người đặt</th><th>Mức giá</th><th>Trạng thái</th></tr></thead>
        <tbody>{bids.data.items.map((bid) => <tr key={bid.bidKey}>
          <td>{dateText(bid.placedAt)}</td><td>{bid.displayName}</td><td className="tabular-nums">{formatMoney(bid.amount)}</td>
          <td><Badge tone={bid.isInvalidated ? "red" : bid.isWinning ? "green" : "slate"}>
            {bid.isInvalidated ? "Không hợp lệ" : bid.isWinning ? "Dẫn đầu" : bid.isOutbid ? "Bị vượt giá" : "Hợp lệ"}
          </Badge></td>
        </tr>)}</tbody>
      </table></div>
      <PaginationBar pagination={bids.data.pagination} page={page} setPage={setPage} loading={bids.loading} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </Card> : !bids.error && <NoData title="Chưa có lượt đặt giá" />}
  </div>;
}

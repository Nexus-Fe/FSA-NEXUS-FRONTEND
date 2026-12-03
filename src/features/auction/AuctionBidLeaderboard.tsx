"use client";

import { useEffect } from "react";
import { Badge, Card, NoData } from "@/components/ui/Primitives";
import { ErrorState } from "@/components/ui/States";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { rankBidders } from "./bid-leaderboard";
import { auctionService } from "./services/auction.service";
import type { BidItem } from "./types";

export function AuctionBidLeaderboard({ auctionId, recentBids = [], inRoom = false, refreshSignal }: {
  auctionId: string;
  recentBids?: BidItem[];
  inRoom?: boolean;
  refreshSignal?: number;
}) {
  const resource = useApiResource(`bid-leaderboard:${auctionId}`, (signal) => auctionService.allBids(auctionId, signal), { keepOnError: true });
  const reloadLeaderboard = resource.reload;
  useEffect(() => {
    if (refreshSignal && refreshSignal > 0) reloadLeaderboard();
  }, [refreshSignal, reloadLeaderboard]);
  const ranking = resource.data ? rankBidders([...resource.data, ...recentBids]) : null;
  return <Card className={inRoom ? "auction-bid-leaderboard auction-room-table-card" : "card-pad auction-bid-leaderboard"}>
    <div className={inRoom ? "toolbar auction-room-table-heading" : "auction-history-heading"}>
      <div>
        <h2>{inRoom ? "Bảng xếp hạng" : "Bảng xếp hạng người tham gia"}</h2>
        {!inRoom && <p>Mỗi người một vị trí theo mức giá hợp lệ cao nhất.</p>}
      </div>
      <button type="button" className="button button-secondary button-small" disabled={resource.loading} onClick={resource.reload}>Cập nhật</button>
    </div>
    {resource.error && <ErrorState title="Không tải được bảng xếp hạng" cause={resource.error} onRetry={resource.reload} />}
    {resource.loading && !resource.data && !resource.error ? <NoData title="Đang tải bảng xếp hạng…" /> : ranking?.length ? (
      <div className="table-scroll" {...(inRoom ? { tabIndex: 0, role: "region", "aria-label": "Bảng xếp hạng người tham gia" } : {})}>
        <table className="data-table">
          <thead><tr>
            <th scope="col">Hạng</th><th scope="col">Người tham gia</th>
            <th scope="col" className={inRoom ? "text-right" : undefined}>Giá cao nhất</th>
            <th scope="col" className={inRoom ? "text-center" : undefined}>Lượt đặt</th><th scope="col">Trạng thái</th>
          </tr></thead>
          <tbody>{ranking.map((bidder, index) => <tr key={bidder.bidderId}>
            <td>{index + 1}</td><td>{bidder.displayName}</td>
            <td className={inRoom ? "text-right auction-room-table-amount" : undefined}><strong>{formatMoney(bidder.highestAmount)}</strong></td>
            <td className={inRoom ? "text-center" : undefined}>{bidder.bidCount}</td>
            <td>{bidder.isWinning && <Badge tone="green">Giá cao nhất</Badge>}</td>
          </tr>)}</tbody>
        </table>
      </div>
    ) : !resource.error && <NoData title="Chưa có người đặt giá" />}
  </Card>;
}

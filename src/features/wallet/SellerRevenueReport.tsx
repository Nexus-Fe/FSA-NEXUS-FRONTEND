"use client";

import { memo, useMemo, useState } from "react";
import { Notice } from "@/components/ui/Notice";
import { Card, SectionHeading } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { loadSellerRevenue, type RevenueAmounts, type RevenueRow } from "./services/seller-revenue.service";
import { RevenuePeriodControl, revenueSeries, type RevenuePeriod } from "./RevenuePeriodControl";
import "./seller-revenue-report.css";

type Period = RevenuePeriod;

function reportView(rows: RevenueRow[], period: Period, now: number) {
  const start = period === "all" ? 0 : now - Number(period) * 86400000;
  const visible = rows.filter(row => {
    const time = new Date(row.completedAt).getTime();
    return Number.isFinite(time) && time >= start && time <= now;
  });
  return { visible: visible.sort((a, b) => b.completedAt.localeCompare(a.completedAt)) };
}

function FlowAmount({ amount, direction }: { amount: number; direction: "credit" | "debit" }) {
  const hasFlow = amount !== 0;
  const actualDirection = amount < 0 ? direction === "credit" ? "debit" : "credit" : direction;
  return <span className={`wallet-amount-badge seller-revenue-flow${hasFlow ? ` wallet-amount-${actualDirection}` : " seller-revenue-flow-zero"}`}>
    {hasFlow ? actualDirection === "credit" ? "+" : "−" : ""}{formatMoney(Math.abs(amount))}
  </span>;
}

const Metric = memo(function Metric({ label, amount, direction }: { label: string; amount: number; direction: "credit" | "debit" }) {
  return <Card className="card-pad seller-revenue-metric"><span>{label}</span><strong><FlowAmount amount={amount} direction={direction} /></strong></Card>;
});

export function SellerRevenueReport() {
  const [period, setPeriod] = useState<Period>("30");
  const [now] = useState(() => Date.now());
  const report = useApiResource("seller-revenue-report", loadSellerRevenue);
  const view = useMemo(() => report.data ? reportView(report.data.rows, period, now) : { visible: [] }, [report.data, period, now]);
  const totals = useMemo(() => view.visible.reduce<RevenueAmounts>((sum, row) => ({
    gross: sum.gross + row.gross,
    productDiscount: sum.productDiscount + row.productDiscount,
    shopDiscount: sum.shopDiscount + row.shopDiscount,
    fee: sum.fee + row.fee,
    net: sum.net + row.net,
  }), { gross: 0, productDiscount: 0, shopDiscount: 0, fee: 0, net: 0 }), [view.visible]);
  const outcomes = useMemo(() => {
    const start = period === "all" ? 0 : now - Number(period) * 86400000;
    const sessions = report.data?.sessions.filter(item => { const time = new Date(item.scheduledEndAt).getTime(); return Number.isFinite(time) && time >= start && time <= now; }) ?? [];
    return { succeeded: sessions.filter(item => item.status.toUpperCase() === "SETTLED").length, failed: sessions.filter(item => item.status.toUpperCase() === "FAILED").length, unsuccessful: sessions.filter(item => ["FAILED", "CANCELLED"].includes(item.status.toUpperCase())).sort((a, b) => b.scheduledEndAt.localeCompare(a.scheduledEndAt)) };
  }, [report.data, period, now]);
  return <section className="seller-revenue-report" aria-label="Báo cáo doanh thu người bán">
    <div className="seller-revenue-heading"><SectionHeading title="Báo cáo doanh thu" /></div>
    <p className="status-note">Tính theo đơn đã hoàn tất. Thực nhận là tiền hàng sau voucher sản phẩm, voucher shop và phí sàn. Voucher do sàn tài trợ thuộc chi phí của sàn.</p>
    <p className="seller-revenue-legend"><span className="wallet-amount-badge wallet-amount-credit">+ Tiền nhận</span><span className="wallet-amount-badge wallet-amount-debit">− Khoản khấu trừ</span></p>
    {report.error && <ErrorState title="Không tải được báo cáo" cause={report.error} onRetry={report.reload} />}
    {report.loading && !report.data ? <LoadingState rows={3} label="Đang tổng hợp đơn bán và đấu giá…" /> : report.data && <>
      {!report.data.complete && <Notice tone="warning" role="status">{report.data.problems.join(" ")} <button className="button button-secondary button-small" type="button" onClick={report.reload}>Thử lại</button></Notice>}
      <RevenuePeriodControl period={period} onChange={setPeriod} rows={report.data.rows} now={now} />
      <div className="seller-revenue-metrics">
        {revenueSeries.map(({ key, label, direction }) => <Metric key={key} label={label}
          amount={totals[key]} direction={direction} />)}
      </div>
      <div className="seller-revenue-outcomes"><span>Phiên đấu giá đã chốt: <strong>{outcomes.succeeded}</strong></span><span>Phiên thất bại: <strong>{outcomes.failed}</strong></span><small>Tính theo thời điểm kết thúc dự kiến của phiên trong kỳ đã chọn.</small></div>
      {outcomes.unsuccessful.length > 0 && <Card className="seller-revenue-table"><div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Phiên không tạo doanh thu</th><th scope="col">Trạng thái</th><th scope="col">Kết thúc dự kiến</th><th scope="col">Doanh thu</th></tr></thead><tbody>{outcomes.unsuccessful.map(item => <tr key={item.auctionId}><td>{item.auctionId.slice(0, 8)}</td><td>{item.status.toUpperCase() === "CANCELLED" ? "Đã hủy" : "Thất bại"}</td><td>{new Date(item.scheduledEndAt).toLocaleDateString("vi-VN")}</td><td>{formatMoney(0)}</td></tr>)}</tbody></table></div></Card>}
      <Card className="seller-revenue-table">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th scope="col">Hoàn tất</th><th scope="col">Đơn</th><th scope="col">Nguồn</th>
              {revenueSeries.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}
            </tr></thead>
            <tbody>{view.visible.length ? view.visible.map(row => <tr key={`${row.source}-${row.id}`}>
              <td>{new Date(row.completedAt).toLocaleDateString("vi-VN")}</td>
              <td>{row.label}</td>
              <td>{row.source === "auction" ? "Đấu giá" : "Bán thường"}</td>
              {revenueSeries.map(({ key, direction }) => <td key={key}><FlowAmount amount={row[key]} direction={direction} /></td>)}
            </tr>) : <tr><td colSpan={3 + revenueSeries.length}>Chưa có đơn hoàn tất trong kỳ.</td></tr>}</tbody>
          </table>
        </div>
      </Card>
    </>}
  </section>;
}

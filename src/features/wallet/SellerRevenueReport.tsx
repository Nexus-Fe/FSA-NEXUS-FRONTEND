"use client";

import { memo, useMemo, useState } from "react";
import { Card, SectionHeading } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney } from "@/lib/presentation";
import { loadSellerRevenue, type RevenueRow } from "./services/seller-revenue.service";
import { RevenuePeriodControl, type RevenuePeriod } from "./RevenuePeriodControl";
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

const Metric = memo(function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <Card className="card-pad seller-revenue-metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</Card>;
});

export function SellerRevenueReport() {
  const [period, setPeriod] = useState<Period>("30");
  const [now] = useState(() => Date.now());
  const report = useApiResource("seller-revenue-report", loadSellerRevenue);
  const view = useMemo(() => report.data ? reportView(report.data.rows, period, now) : { visible: [] }, [report.data, period, now]);
  const totals = useMemo(() => view.visible.reduce((sum, row) => ({ regular: sum.regular + (row.source === "regular" ? row.net : 0), auction: sum.auction + (row.source === "auction" ? row.net : 0), fee: sum.fee + row.fee, gross: sum.gross + row.gross }), { regular: 0, auction: 0, fee: 0, gross: 0 }), [view.visible]);
  const outcomes = useMemo(() => {
    const start = period === "all" ? 0 : now - Number(period) * 86400000;
    const sessions = report.data?.sessions.filter(item => { const time = new Date(item.scheduledEndAt).getTime(); return Number.isFinite(time) && time >= start && time <= now; }) ?? [];
    return { succeeded: sessions.filter(item => item.status.toUpperCase() === "SETTLED").length, failed: sessions.filter(item => item.status.toUpperCase() === "FAILED").length, unsuccessful: sessions.filter(item => ["FAILED", "CANCELLED"].includes(item.status.toUpperCase())).sort((a, b) => b.scheduledEndAt.localeCompare(a.scheduledEndAt)) };
  }, [report.data, period, now]);
  return <section className="seller-revenue-report" aria-label="Báo cáo doanh thu người bán">
    <div className="seller-revenue-heading"><SectionHeading title="Báo cáo doanh thu" /></div>
    <p className="status-note">Chỉ tính đơn đã hoàn tất. Phiên đấu giá thất bại không tạo doanh thu bán hàng; tiền bồi thường cọc được theo dõi riêng trong lịch sử ví.</p>
    {report.error && <ErrorState title="Không tải được báo cáo" cause={report.error} onRetry={report.reload} />}
    {report.loading && !report.data ? <LoadingState rows={3} label="Đang tổng hợp đơn bán và đấu giá…" /> : report.data && <>
      {!report.data.complete && <p className="notice" role="status">{report.data.problems.join(" ")} <button className="button button-secondary button-small" type="button" onClick={report.reload}>Thử lại</button></p>}
      <RevenuePeriodControl period={period} onChange={setPeriod} rows={report.data.rows} now={now} />
      <div className="seller-revenue-metrics"><Metric label={`${report.data.complete ? "" : "Đã tải · "}Bán sản phẩm thường`} value={formatMoney(totals.regular)} /><Metric label={`${report.data.complete ? "" : "Đã tải · "}Đấu giá thành công`} value={formatMoney(totals.auction)} /><Metric label={`${report.data.complete ? "" : "Đã tải · "}Phí chiết khấu cho sàn`} value={formatMoney(totals.fee)} /><Metric label={`${report.data.complete ? "" : "Đã tải · "}Seller nhận sau phí`} value={formatMoney(totals.regular + totals.auction)} detail={`Giá trị trước phí: ${formatMoney(totals.gross)}`} /></div>
      <div className="seller-revenue-outcomes"><span>Phiên đấu giá đã chốt: <strong>{outcomes.succeeded}</strong></span><span>Phiên thất bại: <strong>{outcomes.failed}</strong></span><small>Tính theo thời điểm kết thúc dự kiến của phiên trong kỳ đã chọn.</small></div>
      {outcomes.unsuccessful.length > 0 && <Card className="seller-revenue-table"><div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Phiên không tạo doanh thu</th><th scope="col">Trạng thái</th><th scope="col">Kết thúc dự kiến</th><th scope="col">Doanh thu</th></tr></thead><tbody>{outcomes.unsuccessful.map(item => <tr key={item.auctionId}><td>{item.auctionId.slice(0, 8)}</td><td>{item.status.toUpperCase() === "CANCELLED" ? "Đã hủy" : "Thất bại"}</td><td>{new Date(item.scheduledEndAt).toLocaleDateString("vi-VN")}</td><td>{formatMoney(0)}</td></tr>)}</tbody></table></div></Card>}
      <Card className="seller-revenue-table"><div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Hoàn tất</th><th scope="col">Đơn</th><th scope="col">Nguồn</th><th scope="col">Trước phí</th><th scope="col">Phí sàn</th><th scope="col">Seller nhận</th></tr></thead><tbody>{view.visible.length ? view.visible.map(row => <tr key={`${row.source}-${row.id}`}><td>{new Date(row.completedAt).toLocaleDateString("vi-VN")}</td><td>{row.label}</td><td>{row.source === "auction" ? "Đấu giá" : "Bán thường"}</td><td>{formatMoney(row.gross)}</td><td>{formatMoney(row.fee)}</td><td><strong>{formatMoney(row.net)}</strong></td></tr>) : <tr><td colSpan={6}>Chưa có đơn hoàn tất trong kỳ.</td></tr>}</tbody></table></div></Card>
    </>}
  </section>;
}

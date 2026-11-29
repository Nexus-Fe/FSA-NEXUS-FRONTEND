"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, ButtonLink, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { BackendImage } from "@/components/ui/BackendImage";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { auctionStatusTone, dateText, normalizeAuctionStatus, PaginationBar, statusLabel } from "./AuctionPages";
import { SellerAuctionBidHistory, SellerAuctionRank, type BidderFilter } from "./SellerAuctionBids";
import { SellerAuctionWinners } from "./SellerAuctionWinners";
import { SellerAuctionEditDialog } from "./SellerAuctionEditDialog";
import { auctionService } from "./services/auction.service";
import { auctionOrderService, type AuctionOrderSummary } from "./services/auction-order.service";
import { sellerAuctionService, type SellerAuctionWorkspace } from "./services/seller-auction.service";
import type { AuctionResult } from "./types";
import "../fulfillment/components/shipping-tracking.css";
import "./seller-auction.css";

const tabs = [
  { value: "general", label: "Chung" },
  { value: "rank", label: "Bảng xếp hạng" },
  { value: "history", label: "Lịch sử" },
  { value: "winner", label: "Người thắng cuộc" },
];

const milestones: { label: string; icon: IconName }[] = [
  { label: "Chờ staff duyệt", icon: "clock" },
  { label: "Đang diễn ra", icon: "gavel" },
  { label: "Đã kết thúc", icon: "flag" },
  { label: "Chờ thanh toán", icon: "wallet" },
  { label: "Đã thanh toán", icon: "receiptText" },
];

function AuctionMilestones({ workspace, orders, result }: {
  workspace: SellerAuctionWorkspace; orders?: AuctionOrderSummary[]; result?: AuctionResult | null;
}) {
  const status = normalizeAuctionStatus(workspace.detail.status);
  const paid = orders?.some((order) => Boolean(order.paidAt)) || status === "SETTLED" || result?.phase === "WINNER_PAID_AWAITING_SELLER";
  const waiting = orders?.some((order) => order.status.toLowerCase() === "pendingpayment")
    || ["AWAITING_WINNER_PAYMENT", "AWAITING_RUNNER_UP_PAYMENT"].includes(result?.phase ?? "");
  const settledEnd = status === "ENDED" || status === "FAILED" || status === "SETTLED";
  const stage = paid ? 4 : settledEnd ? (waiting ? 3 : 2) : status === "RUNNING" ? 1 : 0;
  let label = milestones[stage].label;
  if (status === "SCHEDULED") label = "Đã duyệt, chờ bắt đầu";
  if (status === "CANCELLED") label = workspace.rejected ? "Bị staff từ chối" : "Đã hủy";
  if (status === "DRAFT") label = "Bản nháp";
  if (status === "ENDED" && workspace.secondChance?.status.toLowerCase() === "pending") label = "Chờ người kế tiếp nhận lời";
  if (status === "FAILED") label = orders?.some((order) => order.paymentFailed) ? "Thanh toán thất bại" :
    !workspace.approvedAt && !workspace.detail.startedAt ? "Không được duyệt" : "Phiên không thành công";
  const interrupted = status === "CANCELLED" || status === "DRAFT" || status === "FAILED";
  const scheduled = status === "SCHEDULED";
  return <Card className="card-pad">
    <div className="shipment-stepper-head">
      <span className="shipment-stepper-title"><Icon name="gavel" size={18} />Tiến trình phiên đấu giá</span>
      <Badge tone={auctionStatusTone(status)}>{label}</Badge>
    </div>
    <ol className="shipment-stepper" aria-label="Các mốc của phiên đấu giá">{milestones.map((step, index) => {
      const current = index === stage && !interrupted && !scheduled;
      const complete = !current && (index < stage || (index === 0 && (scheduled || Boolean(workspace.detail.startedAt))));
      return <li key={step.label} aria-current={current ? "step" : undefined}
        className={`shipment-step${current ? " is-current" : complete ? " is-done" : ""}`}>
        <span className="shipment-step-icon"><Icon name={complete ? "check" : step.icon} size={18} /></span>
        <span className="shipment-step-label">{step.label}</span>
      </li>;
    })}</ol>
  </Card>;
}

export function SellerAuctionDetailScreen({ auctionId, requestedEdit = false }: { auctionId: string; requestedEdit?: boolean }) {
  const [tab, setTab] = useState("general");
  const [bidder, setBidder] = useState<BidderFilter | null>(null);
  const [edit, setEdit] = useState(requestedEdit);
  const [cancel, setCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<unknown>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const workspace = useApiResource(`seller-auction-workspace:${auctionId}`, (signal) => sellerAuctionService.detail(auctionId, signal));
  const detail = workspace.data?.detail;
  const status = normalizeAuctionStatus(detail?.status);
  const ended = status === "ENDED" || status === "SETTLED" || status === "FAILED" || status === "CANCELLED";

  const result = useApiResource(ended ? `seller-auction-workspace-result:${auctionId}` : null,
    (signal) => auctionService.result(auctionId, signal).then((response) => response.data));
  const orders = useApiResource(ended ? `seller-auction-workspace-orders:${auctionId}` : null,
    (signal) => auctionOrderService.sellerList(1, signal, { auctionId }));

  function refresh() {
    workspace.reload();
    result.reload();
    orders.reload();
  }
  async function cancelAuction() {
    if (cancelling) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await auctionService.cancel(auctionId, cancelReason.trim() || undefined);
      setCancel(false);
      setNotice({ text: "Đã hủy phiên đấu giá." });
      refresh();
    } catch (cause) {
      setCancelError(cause);
    } finally {
      setCancelling(false);
    }
  }

  function openBidder(person: BidderFilter) {
    setBidder(person);
    setTab("history");
  }

  return <div className="auction-surface page-stack">
    <PageHeading title={detail?.productName ?? "Chi tiết phiên đấu giá"} action={<div className="action-row">
      <ButtonLink href={ROUTES.seller.auctions} variant="secondary">Danh sách phiên</ButtonLink>
      <button className="button button-secondary" type="button" onClick={refresh}>Tải lại phiên</button>
    </div>} />
    {notice && <p className={notice.error ? "form-error" : "form-success"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    {workspace.error && <ErrorState cause={workspace.error} onRetry={workspace.reload} />}
    {!workspace.data && workspace.loading && <LoadingState label="Đang tải phiên đấu giá…" />}
    {workspace.data && <>
      <FluidChoiceBar mode="tabs" ariaLabel="Chi tiết phiên đấu giá" options={tabs} value={tab}
        onChange={(value) => { if (value === "history" && tab !== "history") setBidder(null); setTab(value); }} />
      <AuctionMilestones workspace={workspace.data} orders={orders.data?.items} result={result.data} />
      {tab === "general" && <SellerAuctionGeneral workspace={workspace.data} onEdit={() => setEdit(true)} onCancel={() => { setCancelError(null); setCancelReason(""); setCancel(true); }} onBidder={openBidder} />}
      {tab === "rank" && <SellerAuctionRank auctionId={auctionId} onBidder={openBidder} />}
      {tab === "history" && <SellerAuctionBidHistory key={bidder?.bidKey ?? "all"} auctionId={auctionId} filter={bidder} onClear={() => setBidder(null)} />}
      {tab === "winner" && <>
        {orders.error && <ErrorState cause={orders.error} onRetry={orders.reload} />}
        {result.error && <ErrorState cause={result.error} onRetry={result.reload} />}
        {ended && orders.loading && !orders.data && !result.data ? <LoadingState label="Đang tải kết quả…" />
          : <SellerAuctionWinners workspace={workspace.data} result={result.data} orders={orders.data?.items ?? []} onChanged={refresh} />}
      </>}
      {edit && status === "PENDING_APPROVAL" && <SellerAuctionEditDialog workspace={workspace.data}
        onClose={() => setEdit(false)}
        onSaved={() => { setEdit(false); setNotice({ text: "Đã lưu thông số phiên đấu giá." }); refresh(); }}
        onConflict={() => {
          setEdit(false);
          setNotice({ error: true, text: "Phiên vừa thay đổi. Hãy kiểm tra trạng thái và thông số mới nhất trước khi sửa lại." });
          refresh();
        }} />}
      <ConfirmDialog open={cancel} title="Hủy phiên đấu giá?" confirmLabel="Xác nhận hủy phiên"
        cancelLabel="Quay lại" busy={cancelling} error={cancelError} onClose={() => setCancel(false)} onConfirm={() => void cancelAuction()}>
        <label className="field-wrap">Lý do hủy (không bắt buộc)
          <input className="field" value={cancelReason} maxLength={1000} disabled={cancelling} onChange={(event) => setCancelReason(event.target.value)} />
        </label>
      </ConfirmDialog>
    </>}
  </div>;
}

function SellerAuctionGeneral({ workspace, onEdit, onCancel, onBidder }: {
  workspace: SellerAuctionWorkspace; onEdit: () => void; onCancel: () => void; onBidder: (value: BidderFilter) => void;
}) {
  const { detail, approvedAt, reservePriceAmount } = workspace;
  const auctionId = detail.auctionId;
  const [page, setPage] = useState(1);
  const history = useApiResource(`seller-auction-changes:${auctionId}:${page}`,
    (signal) => auctionService.history(auctionId, page, signal).then((response) => response.data));
  const leader = useApiResource(detail.bidCount ? `seller-auction-leader:${auctionId}:${detail.rowVersion}` : null,
    (signal) => sellerAuctionService.topBidder(auctionId, signal));
  const highest = leader.data?.items[0];
  const specs = Array.isArray(detail.specifications) ? detail.specifications
    : Object.entries(detail.specifications ?? {}).map(([name, value]) => ({ name, value }));
  const images = (detail.images ?? []).map((image) => image.url);
  const status = normalizeAuctionStatus(detail.status);

  return <div className="seller-auction-detail-grid">
    <div className="page-stack">
      <Card className="card-pad">
        <h2>Thông số phiên</h2>
        <div className="info-row"><span>Ngày tạo</span><strong>{dateText(detail.createdAt)}</strong></div>
        <div className="info-row"><span>Ngày duyệt</span><strong>{dateText(approvedAt)}</strong></div>
        <div className="info-row"><span>Bắt đầu dự kiến</span><strong>{dateText(detail.scheduledStartAt)}</strong></div>
        <div className="info-row"><span>Kết thúc dự kiến</span><strong>{dateText(detail.scheduledEndAt)}</strong></div>
        {detail.startedAt && <div className="info-row"><span>Bắt đầu thực tế</span><strong>{dateText(detail.startedAt)}</strong></div>}
        {detail.endedAt && <div className="info-row"><span>Kết thúc thực tế</span><strong>{dateText(detail.endedAt)}</strong></div>}
        <div className="info-row"><span>Giá khởi điểm</span><strong>{formatMoney(detail.startPriceAmount)}</strong></div>
        <div className="info-row"><span>Bước giá</span><strong>{formatMoney(detail.bidStepAmount)}</strong></div>
        <div className="info-row"><span>Uy tín tối thiểu</span><strong>{detail.minReputationToBid ?? "—"}</strong></div>
        <div className="info-row"><span>Giá sàn</span><strong>{formatMoney(reservePriceAmount)}</strong></div>
        <div className="info-row"><span>Giá mua ngay</span><strong>{formatMoney(detail.buyNowPriceAmount ?? null)}</strong></div>
        <div className="info-row"><span>Gia hạn chống đặt phút cuối</span><strong>{detail.antiSnipingExtensionMinutes} phút · {detail.extensionCount}/{detail.maxExtensionCount} lần</strong></div>
        <div className="action-row">
          {status === "PENDING_APPROVAL" && <button type="button" className="button button-primary" onClick={onEdit}>Chỉnh sửa phiên đấu giá</button>}
          {(status === "PENDING_APPROVAL" || status === "SCHEDULED" || (status === "RUNNING" && detail.bidCount === 0)) &&
            <button type="button" className="button button-secondary" onClick={onCancel}>Hủy phiên</button>}
          {status === "FAILED" && <ButtonLink href={ROUTES.seller.recreateAuction(auctionId)} variant="secondary">Tạo lại phiên</ButtonLink>}
        </div>
      </Card>
      <Card className="card-pad">
        <h2>Thông tin đặt giá</h2>
        <div className="info-row"><span>Số lượt đặt giá</span><strong>{detail.bidCount}</strong></div>
        <div className="info-row"><span>Giá cao nhất</span><strong>{formatMoney(highest?.highestAmount ?? (detail.bidCount ? detail.currentPriceAmount : null))}</strong></div>
        <div className="info-row"><span>Người đặt cao nhất</span>{highest ?
          <button type="button" className="seller-auction-link" onClick={() => onBidder(highest)}>{highest.displayName}</button> :
          <strong>{leader.loading ? "Đang tải…" : "—"}</strong>}</div>
        {leader.error && <ErrorState cause={leader.error} onRetry={leader.reload} />}
      </Card>
      <Card>
        <div className="toolbar"><h2>Lịch sử trạng thái</h2></div>
        {history.error && <ErrorState cause={history.error} onRetry={history.reload} />}
        {history.loading && !history.data ? <LoadingState label="Đang tải lịch sử trạng thái…" />
          : history.data?.items.length ? <div className="table-scroll"><table className="data-table">
            <thead><tr><th>Thời gian</th><th>Trạng thái</th><th>Lý do</th></tr></thead>
            <tbody>{history.data.items.map((entry) => <tr key={entry.historyId}><td>{dateText(entry.changedAt)}</td>
              <td>{statusLabel(entry.toStatus)}</td><td>{entry.reason ?? "—"}</td></tr>)}</tbody></table></div>
            : !history.error && <NoData title="Chưa có lịch sử trạng thái" />}
        <PaginationBar pagination={history.data?.pagination} page={page} setPage={setPage} />
      </Card>
    </div>
    <Card className="card-pad seller-auction-product">
      <h2>Sản phẩm đấu giá</h2>
      <Link className="seller-auction-product-link" href={ROUTES.seller.auctionProduct(detail.productId)}>
        {detail.primaryImageUrl ? <div className="auction-ops-detail-image">
          <BackendImage src={resolveImageUrl(detail.primaryImageUrl)} alt="" />
        </div> : <NoData title="Chưa có ảnh sản phẩm" />}
        <h3>{detail.productName ?? "Xem sản phẩm đấu giá"}</h3>
      </Link>
      {images.length > 1 && <EvidenceThumbnailGrid urls={images.map((url) => resolveImageUrl(url) ?? url)} title="Ảnh sản phẩm" />}
      <div className="info-row"><span>Mã SKU</span><strong className="mono">{detail.skuId ?? "—"}</strong></div>
      {detail.description && <p>{detail.description}</p>}
      {specs.filter((item) => ["string", "number", "boolean"].includes(typeof item.value)).map(({ name, value }) =>
        <div className="info-row" key={name}><span>{name}</span><strong>{String(value)}</strong></div>)}
    </Card>
  </div>;
}

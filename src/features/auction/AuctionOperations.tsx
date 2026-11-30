"use client";

import Link from "next/link";
import { TimeControlsPanel } from "./TimeControlsPanel";
import { AuctionOpsActions } from "./AuctionOpsActions";
import { describeAuctionPriceFailure, parseOptionalAmount, reserveRestrictionText, validateAuctionPrices } from "./auction-prices";
import { SellerReserveApprovalPanel } from "./SellerReserveApprovalPanel";
import { mayAnswerBelowReserve } from "./reserve-approval";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { Badge, ButtonLink, Card, clickableRowProps, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { BackendImage, ThumbnailBox } from "@/components/ui/BackendImage";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { catalogService } from "@/features/catalog";
import { useSession } from "@/components/auth/SessionProvider";
import { sellerService } from "@/features/seller";
import { SellerAuctionStats } from "./SellerAuctionStats";
import { AuctionOrderSellerActions } from "./AuctionOrderSellerActions";
import { AuctionBidLeaderboard } from "./AuctionBidLeaderboard";
import { auctionService } from "./services/auction.service";
import { isEditableBeforeStart } from "./contract";
import { dateText, message, PaginationBar, StatusFilter, statusLabel, normalizeAuctionStatus, auctionStatusTone } from "./AuctionPages";
import { useAuctionRealtime } from "./use-auction-realtime";
import { refreshIntervalMs } from "./realtime-rules";
import { isAuctionId } from "./validation";
import type { AuctionStatus, AuctionSummary } from "./types";

type Role = "seller" | "staff" | "admin";
const detailHref = (role: Role, id: string) => role === "seller" ? ROUTES.seller.auction(id) : role === "staff" ? ROUTES.staff.auction(id) : ROUTES.admin.auction(id);

function formatTimeAndDate(iso?: string | null) {
  if (!iso) return { time: "—", date: "—" };
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return { time: "—", date: "—" };
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return {
    time: `${hours}:${minutes}`,
    date: `${day}/${month}/${year}`,
  };
}

export function OperationsListScreen({ role }: { role: Role }) {
  const router = useRouter();
  const { user } = useSession();
  const [lookup, setLookup] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [status, setStatus] = useState<AuctionStatus | "ALL">("ALL"); const [page, setPage] = useState(1);
  const resource = useApiResource(`${role}-auctions:${page}:${status}`, (signal) => (role === "seller" ? auctionService.sellerList(page, status, signal) : auctionService.adminList(page, 20, status, signal)).then((response) => response.data));

  return (
    <div className="auction-surface">
      <PageHeading
        title={role === "seller" ? "Quản lý phiên đấu giá" : role === "staff" ? "Giám sát đấu giá" : "Quản lý đấu giá"}
        description={role === "seller" ? "Quản lý và tạo mới các phiên đấu giá cho sản phẩm của gian hàng bạn." : "Theo dõi danh sách và trạng thái các phiên đấu giá toàn sàn."}
        action={role === "seller" ? <div className="action-row"><ButtonLink href={ROUTES.seller.auctionProducts} variant="secondary">Sản phẩm đấu giá</ButtonLink><ButtonLink href={ROUTES.seller.newAuctionProduct} variant="secondary">+ Tạo SP đấu giá</ButtonLink><ButtonLink href={ROUTES.seller.newAuction}>+ Tạo phiên đấu giá</ButtonLink></div> : undefined}
      />
      {role === "seller" && user?.id && (
        <Card className="card-pad">
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Hiệu suất đấu giá của bạn</h3>
          <SellerAuctionStats sellerId={user.id} />
        </Card>
      )}
      <form
        className="auction-lookup"
        onSubmit={(event) => {
          event.preventDefault();
          const id = lookup.trim();
          if (!isAuctionId(id)) {
            setLookupError("Nhập mã phiên UUID hợp lệ.");
            return;
          }
          setLookupError("");
          router.push(detailHref(role, id));
        }}
      >
        <label className="field-wrap">
          Tra cứu theo mã phiên
          <input
            className="field"
            value={lookup}
            onChange={(event) => {
              setLookup(event.target.value);
              setLookupError("");
            }}
            placeholder="UUID của phiên đấu giá"
          />
        </label>
        <button className="button button-secondary">Mở phiên</button>
      </form>
      {lookupError && <p role="alert" className="notice">{lookupError}</p>}
      {resource.data && (
        <div className="auction-result-count">
          {resource.data.pagination.totalCount} phiên phù hợp với bộ lọc
        </div>
      )}
      <StatusFilter status={status} setStatus={(next) => { setStatus(next); setPage(1); }} />
      {resource.error && (
        <div className="notice" role="alert">
          <p>{message(resource.error)}</p>
          <button className="button button-secondary button-small" type="button" onClick={resource.reload}>
            Tải lại danh sách
          </button>
        </div>
      )}
      {resource.loading ? (
        <NoData title="Đang tải phiên đấu giá…" />
      ) : resource.data?.items.length ? (
        <Card>
          <div className="table-scroll">
            <table className="data-table auction-operations-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>Ảnh</th><th>Sản phẩm</th><th>Trạng thái</th>
                  {role === "seller" && <><th>Bắt đầu</th><th>Giá khởi điểm</th></>}
                  <th>{role === "seller" ? "Giá cao nhất hiện tại" : "Giá hiện tại"}</th><th>Lượt đặt giá</th><th>Kết thúc</th>
                  {role !== "seller" && <th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {resource.data.items.map((auction: AuctionSummary) => {
                  const end = formatTimeAndDate(auction.scheduledEndAt);
                  return (
                    <tr key={auction.auctionId} {...(role === "seller" ? clickableRowProps(() => router.push(detailHref(role, auction.auctionId)), "Xem chi tiết phiên") : {})}>
                      <td>
                        <ThumbnailBox
                          src={resolveImageUrl(auction.primaryImageUrl)}
                          alt={auction.productName ?? "Sản phẩm đấu giá"}
                        />
                      </td>
                      <td style={{ wordBreak: "break-word", whiteSpace: "normal", lineHeight: 1.45 }}>
                        <strong style={{ display: "block", color: "var(--text)" }}>
                          {role === "seller" ? <Link href={detailHref(role, auction.auctionId)}>{auction.productName ?? "Sản phẩm chưa có tên"}</Link> : <TruncatedText text={auction.productName ?? "Sản phẩm chưa có tên"} label="Sản phẩm đấu giá" maxWidth={240} />}
                        </strong>
                      </td>
                      <td>
                        <Badge tone={auctionStatusTone(auction.status)}>
                          {statusLabel(auction.status)}
                        </Badge>
                      </td>
                      {role === "seller" && <><td>{dateText(auction.scheduledStartAt)}</td><td>{formatMoney(auction.startPriceAmount)}</td></>}
                      <td style={{ fontWeight: 600 }}>
                        {role === "seller" && (!auction.bidCount || auction.currentPriceAmount == null)
                          ? "—" : formatMoney(auction.currentPriceAmount ?? auction.startPriceAmount)}
                      </td>
                      <td style={{ textAlign: "center" }}>{auction.bidCount}</td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px", lineHeight: 1.25 }}>
                          <strong style={{ fontSize: "14px", fontWeight: 600 }}>{end.time}</strong>
                          <span style={{ fontSize: "12px", color: "var(--muted)" }}>{end.date}</span>
                        </div>
                      </td>
                      {role !== "seller" && <td style={{ textAlign: "right" }}>
                        <ButtonLink
                          href={detailHref(role, auction.auctionId)}
                          small
                          variant="secondary"
                        >
                          Mở phiên
                        </ButtonLink>
                      </td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <NoData title={resource.error ? "Không tải được danh sách" : "Chưa có phiên phù hợp"} />
      )}
      <PaginationBar pagination={resource.data?.pagination} page={page} setPage={setPage} />
    </div>
  );
}

type StatusHistoryEntry = {
  historyId?: string;
  id?: string;
  changedAt: string;
  toStatus: string;
  reason?: string | null;
};

export function OperationsDetailScreen({ role }: { role: Role }) {
  const id = String(useParams<{ id: string }>().id ?? "");
  const detail = useApiResource(isAuctionId(id) ? `ops-auction:${id}` : null, (signal) => auctionService.detail(id, signal).then((response) => response.data.data));
  const history = useApiResource<{ items: StatusHistoryEntry[] }>(isAuctionId(id) ? `auction-history:${id}` : null, (signal) => auctionService.history(id, 1, signal).then((response) => ({ items: response.data.items })));
  const saga = useApiResource(role === "admin" && isAuctionId(id) ? `auction-saga:${id}` : null, (signal) => auctionService.saga(id, signal).then((response) => response.data));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const auction = detail.data;
  const isPrivileged = role === "admin";

  const reloadDetail = detail.reload;
  const reloadHistory = history.reload;
  const reloadSaga = saga.reload;
  const refreshAuction = useCallback(() => {
    reloadDetail();
    reloadHistory();
    if (role === "admin") reloadSaga();
    setRefreshSignal((current) => current + 1);
  }, [role, reloadDetail, reloadHistory, reloadSaga]);

  const realtime = useAuctionRealtime(isAuctionId(id) ? id : null, {
    onBid: refreshAuction,
    onStatusChanged: refreshAuction,
    onCancelled: refreshAuction,
  });
  const liveConnected = realtime === "connected";
  useEffect(() => {
    if (!isAuctionId(id)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshAuction();
    }, refreshIntervalMs(liveConnected));
    return () => window.clearInterval(timer);
  }, [id, liveConnected, refreshAuction]);

  async function cancel() {
    if (isPrivileged && !reason.trim()) {
      setError("Vui lòng nhập lý do can thiệp hủy phiên.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (role === "seller") await auctionService.cancel(id, reason.trim() || undefined);
      else await auctionService.forceCancel(id, reason.trim());
      setSaved(isPrivileged ? "Đã cưỡng chế hủy phiên." : "Đã hủy phiên.");
      setConfirmCancel(false);
      refreshAuction();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể cưỡng chế hủy phiên.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAuctionId(id)) return <NoData title="Mã phiên không hợp lệ" />;
  return (
    <div className="auction-surface">
      <PageHeading
        title={auction?.productName ?? "Chi tiết phiên đấu giá"}
        description={`Mã phiên: ${id}`}
        action={
          <ButtonLink
            href={role === "seller" ? ROUTES.seller.auctions : role === "staff" ? ROUTES.staff.auctions : ROUTES.admin.auctions}
            variant="secondary"
            small
          >
            Quay lại danh sách
          </ButtonLink>
        }
      />
      {(role === "admin" || role === "staff") && auction && <AuctionOpsActions auctionId={id} status={auction.status} refreshSignal={refreshSignal} onChanged={refreshAuction} />}
      {role === "admin" && auction && <TimeControlsPanel auctionId={id} status={auction.status} onApplied={refreshAuction} />}
      {(role === "admin" || role === "staff") && <div className="portal-page-actions"><ButtonLink href={`/${role}/auctions/${encodeURIComponent(id)}/deposits`} variant="secondary">Xem cọc và đối soát</ButtonLink></div>}
      {role === "seller" && normalizeAuctionStatus(auction?.status ?? "") === "PENDING_APPROVAL" && (
        <p className="notice" role="status">Phiên đấu giá đang chờ Admin/Staff duyệt. Phiên sẽ tự động chuyển sang Sắp diễn ra sau khi được duyệt.</p>
      )}
      {role === "seller" && isEditableBeforeStart(auction?.status) && (
        <div className="portal-page-actions">
          <ButtonLink href={ROUTES.seller.editAuction(id)} variant="secondary">Sửa phiên</ButtonLink>
        </div>
      )}
      {detail.error && <p className="notice" role="alert">{message(detail.error)}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      {saved && <p className="form-success" role="status">{saved}</p>}
      {detail.loading && !auction ? (
        <NoData title="Đang tải phiên…" />
      ) : auction ? (
        <div className="auction-operations-detail">
          {/* CỘT TRÁI: CHỈ SỐ CHÍNH & LỊCH SỬ ĐẶT GIÁ */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {/* Dải chỉ số phiên */}
            <Card style={{ padding: "18px 20px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "16px", textAlign: "center" }}>
                <div style={{ borderRight: "1px solid var(--line)", paddingRight: "12px" }}>
                  <span style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 600 }}>
                    Trạng thái
                  </span>
                  <div style={{ marginTop: "6px" }}>
                    <Badge tone={auctionStatusTone(auction.status)}>{statusLabel(auction.status)}</Badge>
                  </div>
                </div>
                <div style={{ borderRight: "1px solid var(--line)", paddingRight: "12px" }}>
                  <span style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 600 }}>
                    Giá hiện tại
                  </span>
                  <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--primary)", marginTop: "4px" }}>
                    {formatMoney(auction.currentPriceAmount ?? auction.startPriceAmount)}
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 600 }}>
                    Lượt đặt giá
                  </span>
                  <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>
                    {auction.bidCount} <span style={{ fontSize: "12px", fontWeight: 400, color: "var(--muted)" }}>lượt</span>
                  </div>
                </div>
              </div>
            </Card>

            <AuctionBidLeaderboard auctionId={id} refreshSignal={refreshSignal} />
            {/* Lịch sử đặt giá */}
            <SellerBidHistory id={id} refreshSignal={refreshSignal} />

            {/* Lịch sử chuyển trạng thái */}
            <Card className="card-pad">
              <h2 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 12px 0" }}>Lịch sử chuyển trạng thái</h2>
              {history.error && <p role="alert" className="notice">{message(history.error)}</p>}
              {history.data?.items.length ? (
                <div className="table-scroll">
                  <table className="data-table" style={{ width: "100%", tableLayout: "fixed" }}>
                    <thead>
                      <tr>
                        <th style={{ width: "35%" }}>Thời điểm</th>
                        <th style={{ width: "30%" }}>Trạng thái</th>
                        <th style={{ width: "35%" }}>Lý do / Căn cứ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.data.items.map((entry: StatusHistoryEntry, idx: number) => (
                        <tr key={entry.historyId || entry.id || idx}>
                          <td>{dateText(entry.changedAt)}</td>
                          <td>
                            <Badge tone={auctionStatusTone(entry.toStatus)}>{statusLabel(entry.toStatus)}</Badge>
                          </td>
                          <td style={{ color: "var(--muted)", fontSize: "12px", wordBreak: "break-word" }}>
                            {entry.reason || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <NoData title={history.loading ? "Đang tải lịch sử…" : "Chưa có lịch sử trạng thái"} />
              )}
            </Card>
          </div>

          {/* CỘT PHẢI: THÔNG SỐ PHIÊN & KHUNG CAN THIỆP XỬ LÝ */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {/* Hình ảnh sản phẩm đấu giá */}
            <Card className="card-pad">
              <h2 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 12px 0" }}>Hình ảnh sản phẩm</h2>
              {(() => {
                const detailImages = [
                  auction.primaryImageUrl,
                  ...(auction.images ?? []).map((img) => img.url),
                ].filter((url, idx, all): url is string => Boolean(url) && all.indexOf(url) === idx);
                return detailImages.length > 0 ? (
                  <div style={{ display: "grid", gap: "10px" }}>
                    <div className="auction-ops-detail-image">
                      <BackendImage src={resolveImageUrl(detailImages[0])} alt={auction.productName ?? "Ảnh sản phẩm đấu giá"} />
                    </div>
                    {detailImages.length > 1 && (
                      <EvidenceThumbnailGrid urls={detailImages} size={64} title={auction.productName ?? "Ảnh sản phẩm đấu giá"} />
                    )}
                  </div>
                ) : (
                  <NoData title="Chưa có ảnh sản phẩm" className="compact" />
                );
              })()}
            </Card>

            {/* Thông số phiên */}
            <Card className="card-pad">
              <h2 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 14px 0" }}>Thông số phiên đấu giá</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Bắt đầu:</span>
                  <strong>{dateText(auction.scheduledStartAt)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Kết thúc:</span>
                  <strong>{dateText(auction.scheduledEndAt)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Bước giá:</span>
                  <strong>{formatMoney(auction.bidStepAmount)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Uy tín tối thiểu:</span>
                  <strong>{auction.minReputationToBid == null ? "Theo quy tắc hệ thống" : `${auction.minReputationToBid} điểm`}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--muted)" }}>Chống sniping:</span>
                  <strong>{auction.extensionCount}/{auction.maxExtensionCount} ({auction.antiSnipingExtensionMinutes} phút/lần)</strong>
                </div>
                {auction.leadingBidderDisplayName && (
                  <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed var(--line)", paddingTop: "8px" }}>
                    <span style={{ color: "var(--muted)" }}>Người dẫn đầu:</span>
                    <strong>{auction.leadingBidderDisplayName}</strong>
                  </div>
                )}
                {role === "admin" && saga.data && (
                  <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed var(--line)", paddingTop: "8px" }}>
                    <span style={{ color: "var(--muted)" }}>Tiến trình đơn:</span>
                    <strong>{saga.data.currentState}</strong>
                  </div>
                )}
                {role === "admin" && saga.data?.stateData?.waitingFor && <div className="auction-saga-wait"><span>Đang chờ</span><strong>{saga.data.stateData.waitingFor}</strong>{saga.data.stateData.deadlineAt && <small>Hạn: {dateText(saga.data.stateData.deadlineAt)}{saga.data.stateData.isOverdue ? " · Đã quá hạn" : ""}</small>}</div>}
                {role === "admin" && saga.data?.stateData?.steps?.length ? <ol className="auction-saga-steps">{saga.data.stateData.steps.map((step, index) => <li key={`${step.name}-${index}`}><strong>{step.name}</strong><span>{step.state}</span>{step.at && <small>{dateText(step.at)}</small>}</li>)}</ol> : null}
              </div>

              {role === "seller" && (
                <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                  <ButtonLink href={ROUTES.seller.auctionResult(id)} variant="secondary" small>
                    Xem kết quả
                  </ButtonLink>
                  {normalizeAuctionStatus(auction.status) === "FAILED" && (
                    <ButtonLink href={ROUTES.seller.recreateAuction(id)} variant="secondary" small>
                      Tạo lại phiên
                    </ButtonLink>
                  )}
                </div>
              )}
            </Card>

            {/* Khung can thiệp / Cưỡng chế hủy phiên */}
            {(isPrivileged || role === "seller" && ["DRAFT", "PENDING_APPROVAL", "SCHEDULED"].includes(normalizeAuctionStatus(auction.status))) && (
              <Card
                className="card-pad"
                style={{
                  borderRadius: "10px",
                  border: isPrivileged ? "1px solid #fecaca" : undefined,
                  background: isPrivileged ? "#fffafa" : undefined,
                }}
              >
                <h2 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 6px 0", color: isPrivileged ? "#b91c1c" : "inherit" }}>
                  {isPrivileged ? "Cưỡng chế hủy phiên" : "Hủy phiên"}
                </h2>
                <p style={{ fontSize: "12px", color: "var(--muted)", margin: "0 0 12px 0", lineHeight: 1.4 }}>
                  {role === "seller"
                    ? "Bạn có thể hủy phiên của mình trước giờ bắt đầu."
                    : "Can thiệp khẩn cấp khi phát hiện gian lận giá hoặc sai sót kỹ thuật. Bắt buộc nhập lý do."}
                </p>

                <label className="field-wrap" style={{ marginBottom: "12px" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600 }}>{isPrivileged ? "Lý do can thiệp *" : "Lý do hủy (không bắt buộc)"}</span>
                  <input
                    className="field"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      setConfirmCancel(false);
                    }}
                    placeholder="Nhập căn cứ xử lý..."
                    style={{ fontSize: "13px" }}
                  />
                </label>

                {confirmCancel && (
                  <p role="alert" className="notice" style={{ fontSize: "12px", marginBottom: "10px" }}>
                    Xác nhận hủy phiên này? Thao tác sẽ được ghi vào lịch sử và không thể hoàn tác.
                  </p>
                )}

                <div className="action-row" style={{ marginTop: 8, display: "flex", gap: "8px" }}>
                  <button
                    className={`button ${isPrivileged ? "auction-danger-button" : "button-secondary"}`}
                    type="button"
                    disabled={
                      busy ||
                      normalizeAuctionStatus(auction.status) === "CANCELLED" ||
                      ["ENDED", "SETTLED", "FAILED"].includes(normalizeAuctionStatus(auction.status)) ||
                      (isPrivileged && !reason.trim())
                    }
                    onClick={() => {
                      if (!confirmCancel) {
                        setConfirmCancel(true);
                        return;
                      }
                      void cancel();
                    }}
                    style={{ width: "100%", padding: "9px 12px", fontSize: "13px", fontWeight: 600 }}
                  >
                    {busy
                      ? "Đang hủy…"
                      : isPrivileged
                      ? confirmCancel
                        ? "Xác nhận hủy ngay"
                        : "Cưỡng chế hủy phiên"
                      : confirmCancel ? "Xác nhận hủy phiên" : "Hủy phiên"}
                  </button>
                  {confirmCancel && (
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      style={{ fontSize: "13px", padding: "9px 12px" }}
                    >
                      Quay lại
                    </button>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : (
        <NoData title="Không có dữ liệu phiên" />
      )}
    </div>
  );
}

export function SellerAuctionResultScreen() { const id = String(useParams<{ id: string }>().id ?? ""); const resource = useApiResource(isAuctionId(id) ? `seller-result:${id}` : null, (signal) => auctionService.result(id, signal).then((response) => response.data)); const result = resource.data; return <div className="auction-surface"><PageHeading title="Kết quả phiên đấu giá" description={`Phiên ${id}`} />{resource.error && <p role="alert" className="notice">{message(resource.error)}</p>}{resource.loading ? <NoData title="Đang tải kết quả…" /> : result ? <><Card className="card-pad"><Badge tone={auctionStatusTone(result.status)}>{statusLabel(result.status)}</Badge><h2>{result.hasWinner ? "Đã xác định người thắng" : "Chưa có người thắng"}</h2><div className="info-row"><span>Người thắng</span><strong>{result.winnerDisplayName ?? result.winnerId ?? "—"}</strong></div><div className="info-row"><span>Giá cuối</span><strong>{formatMoney(result.finalPriceAmount)}</strong></div><div className="info-row"><span>Đơn hàng</span><strong>{result.orderId ?? "Chưa có"}</strong></div><div className="info-row"><span>Hạn thanh toán</span><strong>{dateText(result.paymentDeadlineAt)}</strong></div><ButtonLink href={ROUTES.seller.auction(id)} variant="secondary">Về chi tiết phiên</ButtonLink></Card>{mayAnswerBelowReserve(result) && <SellerReserveApprovalPanel auctionId={id} deadline={result.settlement?.sellerApprovalDeadlineAt} onAnswered={resource.reload} />}{result.orderId && <Card className="card-pad"><AuctionOrderSellerActions orderId={result.orderId} /></Card>}</> : <NoData title="Chưa có kết quả" />}</div>; }

function SellerBidHistory({ id, refreshSignal }: { id: string; refreshSignal?: number }) {
  const [page, setPage] = useState(1);
  const bids = useApiResource(`seller-bids:${id}:${page}`, (signal) => auctionService.bids(id, page, signal).then((response) => response.data));
  const reloadBids = bids.reload;
  useEffect(() => {
    if (refreshSignal && refreshSignal > 0) reloadBids();
  }, [refreshSignal, reloadBids]);
  return <Card className="card-pad">
    <h2>Lịch sử từng lượt đặt giá</h2>
    <p className="auction-history-note">Một người có thể có nhiều lượt trong lịch sử; bảng xếp hạng phía trên chỉ giữ một vị trí cho mỗi người.</p>
    {bids.error && <p role="alert" className="notice">{message(bids.error)}</p>}
    {bids.loading && !bids.data ? <NoData title="Đang tải lịch sử đặt giá…" /> : bids.data?.items.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>#</th><th>Người đặt</th><th>Giá đặt</th><th>Trạng thái</th><th>Thời điểm</th></tr></thead><tbody>{bids.data.items.map((bid) => <tr key={bid.bidId}><td>{bid.sequenceNo}</td><td><strong>{bid.bidderDisplayName}</strong></td><td>{formatMoney(bid.amount)}</td><td><Badge tone={bid.isInvalidated ? "red" : bid.isWinning ? "green" : "slate"}>{bid.isInvalidated ? "Không hợp lệ" : bid.isWinning ? "Dẫn đầu" : bid.isOutbid ? "Đã bị vượt" : "Hợp lệ"}</Badge></td><td>{dateText(bid.placedAt)}</td></tr>)}</tbody></table></div> : <NoData title="Chưa có lượt đặt giá" />}
    <PaginationBar pagination={bids.data?.pagination} page={page} setPage={setPage} />
  </Card>;
}

export function AdminAuctionConfigsScreen() {
  return (
    <div className="auction-surface">
      <PageHeading
        title="Cấu hình quy tắc đấu giá"
        description="Thông tin các quy tắc vận hành và tham số hệ thống áp dụng cho các phiên đấu giá."
        action={
          <div className="action-row" style={{ display: "flex", gap: 8 }}>
            <ButtonLink href={ROUTES.admin.configs} variant="secondary">Cấu hình toàn sàn</ButtonLink>
            <ButtonLink href={ROUTES.admin.auctions} variant="secondary">Quản lý đấu giá</ButtonLink>
            <ButtonLink href="/admin/auction-configs/deposit-policy" variant="secondary">Chính sách cọc</ButtonLink>
          </div>
        }
      />
      <Card className="card-pad">
        <h2>Tham số quy tắc đấu giá hệ thống</h2>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Khóa quy tắc</th>
                <th>Giá trị áp dụng</th>
                <th>Mô tả nghiệp vụ</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>antiSnipingExtensionMinutes</code></td>
                <td><strong>5 phút / lần</strong></td>
                <td>Thời gian tự động gia hạn thêm khi có lượt đặt giá hợp lệ sát giờ kết thúc phiên.</td>
              </tr>
              <tr>
                <td><code>maxExtensionCount</code></td>
                <td><strong>Tối đa theo phiên</strong></td>
                <td>Số lần gia hạn chống sniping tối đa cho phép trong một phiên đấu giá.</td>
              </tr>
              <tr>
                <td><code>minReputationToBid</code></td>
                <td><strong>Theo cấu hình phiên</strong></td>
                <td>Điểm uy tín tối thiểu của Buyer để được phép tham gia đặt giá.</td>
              </tr>
              <tr>
                <td><code>minSellerReputationToCreate</code></td>
                <td><strong>50 điểm</strong></td>
                <td>Điểm uy tín tối thiểu của Seller để tạo hoặc mở lại phiên đấu giá mới.</td>
              </tr>
              <tr>
                <td><code>minAuctionDurationMinutes</code></td>
                <td><strong>60 phút</strong></td>
                <td>Thời lượng tối thiểu từ thời điểm bắt đầu đến thời điểm kết thúc dự kiến.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function localDate(value: string | Date): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function defaultAuctionWindow(): { start: string; end: string } {
  const start = new Date(Date.now() + 5 * 60_000);
  const end = new Date(start.getTime() + 60 * 60_000);
  return { start: localDate(start), end: localDate(end) };
}
const emptySubscribe = () => () => {};
export function SellerAuctionEditorScreen({ edit = false, recreate = false }: { edit?: boolean; recreate?: boolean }) {
  const id = String(useParams<{ id?: string }>().id ?? ""); const router = useRouter(); const { user } = useSession();
  const searchParams = useSearchParams();
  const preselectedProductId = searchParams.get("productId") ?? "";
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const detail = useApiResource((edit || recreate) && isAuctionId(id) ? `edit-auction:${id}` : null, (signal) => auctionService.detail(id, signal).then((response) => response.data.data));
  const products = useApiResource(!edit && !recreate ? "seller-auction-products" : null, (signal) => catalogService.listSellerAuctionProducts("", signal).then((response) => response.data.items.filter((product) => product.status.toUpperCase() === "ACTIVE")));
  const sellerProfile = useApiResource(!edit && !recreate ? "auction-seller-profile" : null, (signal) => sellerService.getProfile(signal).then((response) => "data" in response ? response.data : response));
  const [form, setForm] = useState<{
    productId: string;
    skuId: string;
    startPriceAmount: string;
    bidStepAmount: string;
    scheduledStartAt?: string;
    scheduledEndAt?: string;
    reservePriceAmount: string;
    buyNowPriceAmount: string;
  }>({ productId: preselectedProductId, skuId: "", startPriceAmount: "", bidStepAmount: "", reservePriceAmount: "", buyNowPriceAmount: "" });
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const defaultWindow = useMemo(() => (isClient && !edit && !recreate ? defaultAuctionWindow() : null), [isClient, edit, recreate]);
  // The reserve price may be locked after three declines in a row; the seller sees why instead of a refusal after sending.
  const reserveStatus = useApiResource("seller-reserve-status-editor", (signal) => auctionService.sellerReserveStatus(signal));
  const reserveLocked = Boolean(reserveStatus.data?.isReserveRestricted);
  // Only when editing: the stored prices, so the form can show them and check the new ones against them. Older servers answer 404 and the form works without.
  const storedPricing = useApiResource(edit && isAuctionId(id) ? `edit-auction-pricing:${id}` : null, (signal) => auctionService.sellerPricing(id, signal));
  const initial = (edit || recreate) && detail.data ? { productId: detail.data.productId, skuId: detail.data.skuId ?? "", startPriceAmount: String(detail.data.startPriceAmount), bidStepAmount: String(detail.data.bidStepAmount), scheduledStartAt: recreate ? "" : localDate(detail.data.scheduledStartAt), scheduledEndAt: recreate ? "" : localDate(detail.data.scheduledEndAt), reservePriceAmount: "", buyNowPriceAmount: "" } : null;
  const baseFields = initial && !form.productId ? initial : form;
  const fields = {
    ...baseFields,
    scheduledStartAt: baseFields.scheduledStartAt ?? defaultWindow?.start ?? "",
    scheduledEndAt: baseFields.scheduledEndAt ?? defaultWindow?.end ?? "",
  };
  const selectedProduct = useApiResource(!edit && !recreate && fields.productId ? `auction-product:${fields.productId}` : null, (signal) => catalogService.getAuctionProduct(fields.productId, signal).then((response) => response.data));

  const autoSkuId = useMemo(() => {
    if (baseFields.skuId) return baseFields.skuId;
    const activeVariant = selectedProduct.data?.variants?.find((v) => v.status?.toUpperCase() === "ACTIVE")
      ?? selectedProduct.data?.variants?.[0];
    return activeVariant?.variantId ?? "";
  }, [baseFields.skuId, selectedProduct.data]);

  const resolvedFields = {
    ...fields,
    skuId: fields.skuId || autoSkuId,
  };

  const productIsOwned = Boolean(selectedProduct.data && user && [user.id, sellerProfile.data?.shopId].includes(selectedProduct.data.sellerId) && selectedProduct.data.saleType.toUpperCase() === "AUCTION" && selectedProduct.data.status.toUpperCase() === "ACTIVE");
  const set = (key: keyof typeof form, value: string) => setForm((previous) => ({ ...(initial && !previous.productId ? initial : previous), [key]: value }));
  async function submit(event: FormEvent) { event.preventDefault(); if (!edit && !recreate && user?.reputationScore !== undefined && user.reputationScore < 50) { setError("Điểm uy tín Seller phải đạt tối thiểu 50."); return; } if (!edit && !recreate && (!productIsOwned || !selectedProduct.data?.variants.some((variant) => variant.variantId === resolvedFields.skuId && variant.status.toUpperCase() === "ACTIVE"))) { setError("Sản phẩm/SKU phải thuộc gian hàng của bạn và đang hoạt động."); return; } const start = new Date(resolvedFields.scheduledStartAt); const end = new Date(resolvedFields.scheduledEndAt); if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) { setError("Thời gian bắt đầu/kết thúc không hợp lệ (kết thúc phải sau bắt đầu)."); return; } if (Number(resolvedFields.startPriceAmount) < 0 || Number(resolvedFields.bidStepAmount) <= 0) { setError("Giá khởi điểm và bước giá không hợp lệ."); return; } const reserve = reserveLocked ? null : parseOptionalAmount(resolvedFields.reservePriceAmount); const buyNow = parseOptionalAmount(resolvedFields.buyNowPriceAmount); const priceProblem = validateAuctionPrices({ start: Number(resolvedFields.startPriceAmount), reserve: reserve ?? storedPricing.data?.reservePriceAmount ?? null, buyNow: buyNow ?? storedPricing.data?.buyNowPriceAmount ?? null }); if (priceProblem) { setError(priceProblem); return; } setBusy(true); setError(""); try { const body = { startPriceAmount: Number(resolvedFields.startPriceAmount), bidStepAmount: Number(resolvedFields.bidStepAmount), scheduledStartAt: start.toISOString(), scheduledEndAt: end.toISOString(), ...(reserve != null ? { reservePriceAmount: reserve } : {}), ...(buyNow != null ? { buyNowPriceAmount: buyNow } : {}) }; if (edit) { await auctionService.update(id, body); router.push(ROUTES.seller.auction(id)); } else if (recreate) { const response = await auctionService.recreate(id, body); router.push(ROUTES.seller.auction(response.data.auctionId)); } else { const response = await auctionService.create({ skuId: resolvedFields.skuId, ...body }); router.push(ROUTES.seller.auction(response.data.auctionId)); } } catch (cause) { setError(describeAuctionPriceFailure(cause) ?? message(cause as Error)); } finally { setBusy(false); } }
  if (edit && detail.data && !isEditableBeforeStart(detail.data.status)) return <NoData title="Chỉ phiên chờ duyệt hoặc chưa bắt đầu mới được sửa" />;
  if (recreate && detail.data && normalizeAuctionStatus(detail.data.status) !== "FAILED") return <NoData title="Chỉ phiên không thành công mới được tạo lại" />;
  const editingPendingApproval = edit && normalizeAuctionStatus(detail.data?.status) === "PENDING_APPROVAL";
  return <div className="auction-surface"><PageHeading title={edit ? "Sửa phiên đấu giá" : recreate ? "Tạo lại phiên đấu giá" : "Tạo phiên đấu giá"} description={`Điểm uy tín Seller tối thiểu: 50${user?.reputationScore !== undefined ? ` · Điểm hiện tại: ${user.reputationScore}` : ""}.`} />{editingPendingApproval && <p className="notice" role="status">Phiên đang chờ Admin/Staff duyệt trước khi mở lịch chạy. Nếu đã quá giờ bắt đầu dự kiến, hãy cập nhật lại lịch sang tương lai để Admin/Staff có thể duyệt.</p>}{detail.error && <p className="notice" role="alert">{message(detail.error)}</p>}{products.error && <p className="notice" role="alert">{message(products.error)}</p>}{sellerProfile.error && <p className="notice" role="alert">Không tải được hồ sơ gian hàng: {message(sellerProfile.error)}</p>}{selectedProduct.error && <p className="notice" role="alert">{message(selectedProduct.error)}</p>}{selectedProduct.data && !productIsOwned && !sellerProfile.loading && <p className="notice" role="alert">Sản phẩm không thuộc gian hàng của bạn hoặc chưa hoạt động.</p>}{error && <p className="notice" role="alert">{error}</p>}{(edit || recreate) && detail.loading ? <NoData title="Đang tải phiên…" /> : <form onSubmit={(event) => void submit(event)}><Card className="card-pad"><div className="form-grid">{!edit && !recreate && <><label className="field-wrap">Sản phẩm<select className="select-field" required value={resolvedFields.productId} onChange={(event) => { setForm((previous) => ({ ...previous, productId: event.target.value, skuId: "" })); }}><option value="">Chọn sản phẩm</option>{products.data?.map((product) => <option value={product.productId} key={product.productId}>{product.name}</option>)}</select></label><label className="field-wrap">SKU<select className="select-field" required value={resolvedFields.skuId} onChange={(event) => set("skuId", event.target.value)}><option value="">Chọn SKU</option>{selectedProduct.data?.variants?.filter((variant) => variant.status.toUpperCase() === "ACTIVE").map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.name || variant.skuCode}</option>)}</select></label></>}<label className="field-wrap">Giá khởi điểm<input className="field" type="number" min="0" required value={resolvedFields.startPriceAmount} onChange={(event) => set("startPriceAmount", event.target.value)} /></label><label className="field-wrap">Bước giá<input className="field" type="number" min="1" required value={resolvedFields.bidStepAmount} onChange={(event) => set("bidStepAmount", event.target.value)} /></label><label className="field-wrap">Giá sàn (bí mật, tùy chọn)<input className="field" type="number" min="0" step="0.01" disabled={reserveLocked} value={resolvedFields.reservePriceAmount} onChange={(event) => set("reservePriceAmount", event.target.value)} /><small>{reserveLocked ? reserveRestrictionText(reserveStatus.data?.reserveRestrictedUntil) : edit ? `Để trống = giữ nguyên giá sàn đã đặt (không thể xóa giá sàn).${storedPricing.data ? (storedPricing.data.reservePriceAmount != null ? ` Giá sàn hiện tại: ${formatMoney(storedPricing.data.reservePriceAmount)}.` : " Phiên này chưa có giá sàn.") : ""}` : recreate ? "Giá sàn của phiên mới. Để trống nếu không dùng; không tự giữ giá sàn của phiên cũ." : "Để trống nếu không dùng giá sàn."}</small></label><label className="field-wrap">Giá mua ngay (tùy chọn)<input className="field" type="number" min="0" step="0.01" value={resolvedFields.buyNowPriceAmount} onChange={(event) => set("buyNowPriceAmount", event.target.value)} /><small>{edit ? `Để trống = giữ nguyên giá mua ngay đã đặt (không thể xóa).${storedPricing.data?.buyNowPriceAmount != null ? ` Hiện tại: ${formatMoney(storedPricing.data.buyNowPriceAmount)}.` : ""}` : recreate ? "Giá mua ngay của phiên mới. Để trống nếu không dùng." : "Để trống nếu không dùng Mua ngay."}</small></label><label className="field-wrap">Bắt đầu<input className="field" type="datetime-local" required value={resolvedFields.scheduledStartAt} onChange={(event) => set("scheduledStartAt", event.target.value)} />{resolvedFields.scheduledStartAt && <small>Hiển thị theo giờ VN: {dateText(resolvedFields.scheduledStartAt)}</small>}</label><label className="field-wrap">Kết thúc<input className="field" type="datetime-local" required value={resolvedFields.scheduledEndAt} onChange={(event) => set("scheduledEndAt", event.target.value)} />{resolvedFields.scheduledEndAt && <small>Hiển thị theo giờ VN: {dateText(resolvedFields.scheduledEndAt)}</small>}</label></div><div className="action-row"><button className="button button-primary" disabled={busy || (!edit && !recreate && (!products.data?.length || !productIsOwned || !resolvedFields.skuId || (user?.reputationScore !== undefined && user.reputationScore < 50)))}>{edit ? "Lưu thay đổi" : recreate ? "Tạo lại phiên" : "Tạo phiên"}</button><ButtonLink href={ROUTES.seller.auctions} variant="secondary">Hủy</ButtonLink></div></Card></form>}</div>;
}














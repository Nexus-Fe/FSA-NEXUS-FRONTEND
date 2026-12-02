"use client";

import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { BackendImage } from "@/components/ui/BackendImage";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";

import { AdminPagination, Badge, ButtonLink, Card, NoData, PageHeading, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { SkeletonCards, SkeletonPage } from "@/components/ui/Skeletons";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { ROUTES } from "@/constants/routes";
import { ApiError } from "@/lib/api/client";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { AuctionOrderPayment } from "./AuctionOrderPayment";
import { catalogService } from "@/features/catalog";
import { SelectBox } from "@/components/ui/SelectBox";
import { ListingFilterChips, ListingFilterForm, ListingKeywordField, ListingPriceFields, listingPriceError } from "@/features/catalog/ListingFilters";
import { CategoryCheckboxPicker } from "@/features/catalog/CategoryCheckboxPicker";
import { loadCategories } from "@/features/catalog/categories";
import { auctionOrderService } from "./services/auction-order.service";
import { orderedImages } from "@/features/catalog/product-images";
import { walletService } from "@/features/wallet/services/wallet.service";
import { fulfillmentService, OrderProgressStepper, ShipmentTimelineList, TrackingCodeBar } from "@/features/fulfillment";
import { AuctionBidLeaderboard } from "./AuctionBidLeaderboard";
import { AuctionUnavailableState } from "./AuctionUnavailableState";
import { BuyerAuctionOffers } from "./BuyerAuctionOffers";
import { BuyerAuctionOutcomePanel } from "./BuyerAuctionOutcomePanel";
import { AuctionResultExtras } from "./AuctionResultExtras";
import { AuctionDepositPanel } from "./AuctionDepositPanel";
import { AuctionBuyNowPanel } from "./AuctionBuyNowPanel";
import { AuctionWatchButton } from "./AuctionWatchButton";
import { AuctionReportModal } from "./components/AuctionReportModal";
import { canOfferBuyNow, shouldOfferBuyNowBeforeBid } from "./buy-now-outcome";
import { canWatchAuction } from "./watch";
import { useAuctionRealtime, useAuctionStatusRefresh } from "./use-auction-realtime";
import { accumulateQuickBid, describeBidIncrement, latestOutbid, minNextBidAmount, parsePositiveBidInput, QUICK_BID_STEPS, refreshIntervalMs, type BidPlacedEvent } from "./realtime-rules";
import { describeOutcome } from "./auction-outcome";
import { notificationsChangedEvent } from "@/features/notification/services/notification.service";
import { auctionService } from "./services/auction.service";
import { normalizeAuctionStatus, statusLabel, auctionStatusTone } from "./contract";
import type { AuctionStatus, AuctionSummary, Pagination, PlaceBidResponse } from "./types";
import { shopAuctionHref, shopAuctionStatuses, type ShopAuctionStatus } from "./seller-stats";
import { isAuctionId } from "./validation";
import { formatDateTimeVN } from "@/lib/date-time";
import "./auction-portal.css";
import "./buyer-auction-frame.css";

export { normalizeAuctionStatus, statusLabel, auctionStatusTone } from "./contract";

export const auctionStatuses: (AuctionStatus | "ALL")[] = ["ALL", "PENDING_APPROVAL", "RUNNING", "SCHEDULED", "DRAFT", "ENDED", "SETTLED", "FAILED", "CANCELLED"];

export const dateText = (value: string | null | undefined) => formatDateTimeVN(value, "Chưa có dữ liệu");
/** Text for a failed bid or other write: keeps the back end's own wording, because the bid rules are not all in the dictionary yet. */
export const writeMessage = (error: Error | null) => error instanceof ApiError && error.status === 503 ? "Dịch vụ đấu giá hiện không khả dụng. Vui lòng thử lại sau." : error?.message ?? "";
/** Text for a failed load: the dictionary wording, never the back end's own message. */
export const message = (error: Error | null) => error instanceof ApiError && error.status === 503 ? "Dịch vụ đấu giá hiện không khả dụng. Vui lòng thử lại sau." : error ? formatError(describeError(error, { operation: "read" })) : "";

export function PaginationBar({ pagination, page, setPage, onPageSizeChange, loading = false, itemLabel = "phiên đấu giá" }: { pagination?: Pagination; page: number; setPage: (page: number) => void; onPageSizeChange?: (pageSize: number) => void; loading?: boolean; itemLabel?: string }) {
  if (!pagination) return null;
  return (
    <AdminPagination
      page={page}
      pageSize={pagination.pageSize}
      totalItems={pagination.totalCount}
      totalPages={pagination.totalPages}
      loading={loading}
      onPageChange={setPage}
      onPageSizeChange={onPageSizeChange}
      itemLabel={itemLabel}
    />
  );
}

export function StatusFilter({ status, setStatus, options = auctionStatuses }: { status: AuctionStatus | "ALL"; setStatus: (status: AuctionStatus | "ALL") => void; options?: (AuctionStatus | "ALL")[] }) {
  return <FluidChoiceBar mode="filter" ariaLabel="Lọc trạng thái phiên" options={options.map((option) => ({ value: option, label: statusLabel(option) }))} value={status} onChange={setStatus} />;
}

export function AuctionTile({ auction, href }: { auction: AuctionSummary; href: string }) {
  const status = normalizeAuctionStatus(auction.status);
  const title = auction.productName ?? "Sản phẩm chưa có tên";
  const image = resolveImageUrl(auction.primaryImageUrl);
  const priceLabel = auction.currentPriceAmount == null ? "Giá khởi điểm" :
    status === "ENDED" || status === "SETTLED" ? "Giá cuối phiên" : "Giá hiện tại";

  return <Link href={href} className="auction-tile" aria-label={`Xem phiên ${title}`}>
    <div className="auction-tile-image">
      {image ? <BackendImage src={image} alt="" compact /> : <div className="auction-tile-placeholder" aria-hidden="true">
        <Icon name="package" size={32} />
      </div>}
      <Badge tone={auctionStatusTone(status)}>{statusLabel(status)}</Badge>
    </div>
    <div className="auction-tile-body">
      <div className={`auction-tile-timing${status === "RUNNING" ? " is-live" : ""}`}>
        <span>{status === "RUNNING" ? <>Đang diễn ra · Còn <Countdown end={auction.scheduledEndAt} /></> :
          `${status === "SCHEDULED" ? "Mở phiên" : "Kết thúc"} · ${dateText(status === "SCHEDULED" ? auction.scheduledStartAt : auction.scheduledEndAt)}`}</span>
      </div>
      <h3 title={title}>{title}</h3>
      <div className="auction-tile-bids">{auction.bidCount} lượt đặt giá · {priceLabel}</div>
      <div className="auction-tile-footer">
        <div className="auction-tile-price">
          <strong>{formatMoney(auction.currentPriceAmount ?? auction.startPriceAmount)}</strong>
        </div>
      </div>
    </div>
  </Link>;
}

const auctionSortOptions = [
  { value: "", label: "Mặc định" },
  { value: "newest", label: "Mới nhất" },
  { value: "endingSoon", label: "Sắp kết thúc" },
  { value: "priceAsc", label: "Giá thấp đến cao" },
  { value: "priceDesc", label: "Giá cao đến thấp" },
  { value: "mostBids", label: "Nhiều lượt đặt giá" },
];

const emptyAuctionFilters = { keyword: "", categoryIds: new Array<string>(), sortBy: "", minPrice: "", maxPrice: "" };

export function AuctionListScreen({ sellerId = "", shopStatus = "ALL" }: {
  sellerId?: string;
  shopStatus?: ShopAuctionStatus;
} = {}) {
  const router = useRouter();
  const defaultStatus = sellerId ? "ALL" : "RUNNING";
  const [marketStatus, setMarketStatus] = useState<ShopAuctionStatus>("RUNNING");
  const status = sellerId ? shopStatus : marketStatus;
  const [cursor, setCursor] = useState({ status, page: 1 });
  const page = cursor.status === status ? cursor.page : 1;
  const [pageSize, setPageSize] = useState(10);
  const [filters, setFilters] = useState(emptyAuctionFilters);
  const [draft, setDraft] = useState(emptyAuctionFilters);
  const [draftStatus, setDraftStatus] = useState<ShopAuctionStatus | null>(null);
  const [filterError, setFilterError] = useState("");
  const statuses = sellerId ? shopAuctionStatuses : shopAuctionStatuses.filter(({ value }) =>
    value === "RUNNING" || value === "SCHEDULED" || value === "ENDED" || value === "SETTLED",
  );

  const categories = useApiResource("/api/v1/categories", loadCategories);
  const categoryRows = categories.data ?? [];
  const auctions = useApiResource(
    `public-auctions:${sellerId}:${status}:${page}:${pageSize}:${JSON.stringify(filters)}`,
    (signal) => auctionService.list(page, pageSize, status, signal, { ...filters, sellerId }).then(response => response.data),
    { keepPreviousData: !sellerId },
  );

  function applyFilters(nextFilters: typeof filters, nextStatus = status) {
    setFilters(nextFilters);
    setDraft(nextFilters);
    setDraftStatus(null);
    setFilterError("");
    setCursor({ status: nextStatus, page: 1 });
    if (nextStatus === status) return;
    if (sellerId) router.push(shopAuctionHref(sellerId, nextStatus), { scroll: false });
    else setMarketStatus(nextStatus);
  }

  const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (filters.keyword) chips.push({
    key: "keyword", label: `Từ khóa: "${filters.keyword}"`, onClear: () => applyFilters({ ...filters, keyword: "" }),
  });
  if (filters.categoryIds.length) {
    const category = filters.categoryIds.length === 1 ? categoryRows.find(({ id }) => id === filters.categoryIds[0]) : null;
    chips.push({
      key: "category", label: category ? `Danh mục: ${category.name}` : `${filters.categoryIds.length} danh mục`,
      onClear: () => applyFilters({ ...filters, categoryIds: [] }),
    });
  }
  if (status !== defaultStatus) chips.push({
    key: "status", label: `Trạng thái: ${statusLabel(status)}`, onClear: () => applyFilters(filters, defaultStatus),
  });
  const sort = auctionSortOptions.find(({ value }) => value === filters.sortBy);
  if (sort && filters.sortBy) chips.push({
    key: "sort", label: sort.label, onClear: () => applyFilters({ ...filters, sortBy: "" }),
  });
  if (filters.minPrice || filters.maxPrice) {
    const min = filters.minPrice && formatMoney(Number(filters.minPrice));
    const max = filters.maxPrice && formatMoney(Number(filters.maxPrice));
    const price = min && max ? `${min} – ${max}` : min ? `Từ ${min}` : `Đến ${max}`;
    chips.push({
      key: "price", label: `Giá: ${price}`, onClear: () => applyFilters({ ...filters, minPrice: "", maxPrice: "" }),
    });
  }

  const hasDraftFilter = Boolean(chips.length || draft.keyword.trim() || draft.categoryIds.length ||
    draft.sortBy || draft.minPrice || draft.maxPrice || (draftStatus && draftStatus !== defaultStatus));
  const clearFilters = () => applyFilters(emptyAuctionFilters, defaultStatus);

  return <div className="auction-surface auction-market-list">
    {sellerId
      ? <SectionHeading title="Phiên đấu giá của gian hàng" />
      : <PageHeading title="Đấu giá" description="Khám phá các phiên đang diễn ra và sắp bắt đầu." />}
    <div className="split catalog-layout">
      <ListingFilterForm title="Bộ lọc đấu giá" activeFilterCount={chips.length} hasDraftFilter={hasDraftFilter}
        filterError={filterError} onClear={clearFilters} onApply={() => {
          const error = listingPriceError(draft.minPrice, draft.maxPrice);
          if (error) {
            setFilterError(error);
            return;
          }
          applyFilters({ ...draft, keyword: draft.keyword.trim() }, draftStatus ?? status);
        }}>
        <ListingKeywordField value={draft.keyword} onChange={(keyword) => setDraft({ ...draft, keyword })}
          placeholder="Tên sản phẩm đấu giá" />
        <div className="field-wrap">
          <CategoryCheckboxPicker categories={categoryRows} value={draft.categoryIds}
            onChange={(categoryIds) => setDraft({ ...draft, categoryIds })} />
          {categories.error && <small role="alert">{message(categories.error)}</small>}
        </div>
        <div className="field-wrap">
          <label htmlFor="auction-list-status">Trạng thái phiên</label>
          <SelectBox id="auction-list-status" ariaLabel="Trạng thái phiên" options={[...statuses]}
            value={draftStatus ?? status} onChange={(value) => setDraftStatus(value as ShopAuctionStatus)} />
        </div>
        <div className="field-wrap">
          <label htmlFor="auction-list-sort">Sắp xếp theo</label>
          <SelectBox id="auction-list-sort" ariaLabel="Sắp xếp theo" options={auctionSortOptions}
            value={draft.sortBy} onChange={(sortBy) => setDraft({ ...draft, sortBy })} />
        </div>
        <ListingPriceFields minPrice={draft.minPrice} maxPrice={draft.maxPrice}
          setMinPrice={(minPrice) => setDraft({ ...draft, minPrice })}
          setMaxPrice={(maxPrice) => setDraft({ ...draft, maxPrice })} />
      </ListingFilterForm>
      <div className="catalog-results">
        <ListingFilterChips chips={chips} onClear={clearFilters} />
        {auctions.error && <ErrorState cause={auctions.error} onRetry={auctions.reload} />}
        {auctions.loading && !auctions.data ? <SkeletonCards count={6} /> : auctions.data?.items.length
          ? <div className="auction-list-grid data-state-region" data-refreshing={auctions.refreshing ? "true" : undefined}>
              {auctions.data.items.map((auction) => <AuctionTile key={auction.auctionId} auction={auction} href={ROUTES.auction.room(auction.auctionId)} />)}
            </div>
          : !auctions.error && <NoData title="Chưa có phiên phù hợp" />}
        <PaginationBar pagination={auctions.data?.pagination} page={page} setPage={(nextPage) => setCursor({ status, page: nextPage })}
          loading={auctions.loading} onPageSizeChange={(size) => { setCursor({ status, page: 1 }); setPageSize(size); }} />
      </div>
    </div>
  </div>;
}

function useAuctionId() { return String(useParams<{ id: string }>().id ?? ""); }
function useClock(offsetMs = 0) { const [now, setNow] = useState(0); useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []); return now ? now + offsetMs : 0; }
function Countdown({ end, offsetMs = 0 }: { end: string; offsetMs?: number }) { const now = useClock(offsetMs); const remaining = Math.max(0, new Date(end).getTime() - now); const days = Math.floor(remaining / 86400000); const hours = Math.floor(remaining / 3600000) % 24; const minutes = Math.floor(remaining / 60000) % 60; const seconds = Math.floor(remaining / 1000) % 60; const text = days ? `${days} ngày ${hours} giờ ${minutes} phút` : `${hours} giờ ${minutes} phút ${seconds} giây`; return <time dateTime={end}>{now ? remaining ? text : "Đã hết giờ" : "Đang cập nhật…"}</time>; }

const auctionTone = (status: string) => auctionStatusTone(status);
const specificationText = (value: unknown) => typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : Array.isArray(value) ? value.map(String).join(", ") : value && typeof value === "object" ? JSON.stringify(value) : "";
const specificationRows = (value: unknown): { name: string; value: string }[] => {
  if (Array.isArray(value)) return value.filter((item): item is { name: string; value: unknown } => Boolean(item && typeof item === "object" && typeof item.name === "string")).map((item) => ({ name: item.name, value: specificationText(item.value) })).filter((item) => item.value);
  if (value && typeof value === "object") return Object.entries(value).map(([name, item]) => ({ name, value: specificationText(item) })).filter((item) => item.value);
  return [];
};

export function AuctionRoomScreen() {
  const id = useAuctionId(); const { user } = useSession(); const canBid = Boolean(user?.roles?.some((role) => /^(buyer|customer|seller)$/i.test(role)) || /^(buyer|customer|seller)$/i.test(user?.role ?? ""));
  const detail = useApiResource(isAuctionId(id) ? `auction:${id}` : null, (signal) => auctionService.detail(id, signal).then(({ data, headers }) => { const serverTime = Date.parse(headers.get("Date") ?? ""); return { auction: data.data, version: String(data.data.rowVersion), clockOffsetMs: Number.isFinite(serverTime) ? serverTime - Date.now() : 0 }; }), { keepOnError: true });
  const auction = detail.data?.auction;
  const currentStatus = normalizeAuctionStatus(auction?.status ?? "");
  const detailEnded = currentStatus === "ENDED" || currentStatus === "SETTLED" || currentStatus === "FAILED" || currentStatus === "CANCELLED";
  const productId = detail.data?.auction.productId;
  const catalogProduct = useApiResource(productId ? `auction-product-images:${productId}` : null, (signal) => catalogService.getAuctionProductDetail(productId!, signal).then((response) => response.data));
  const requirement = useApiResource(isAuctionId(id) && user?.id ? `auction-deposit-requirement:${id}:${user.id}` : null, (signal) => auctionService.depositRequirement(id, signal), { keepOnError: true });
  const deposit = useApiResource(isAuctionId(id) && user?.id ? `auction-deposit:${id}:${user.id}` : null, (signal) => auctionService.myDeposit(id, signal), { keepOnError: true });
  const wallet = useApiResource(isAuctionId(id) && user?.id && canBid ? `auction-wallet:${user.id}` : null, (signal) => walletService.getBalance(signal), { keepOnError: true });
  const now = useClock(detail.data?.clockOffsetMs ?? 0);
  const [amount, setAmount] = useState(""); const [selectedImage, setSelectedImage] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [success, setSuccess] = useState(""); const [latestBid, setLatestBid] = useState<(PlaceBidResponse & { bidderId: string }) | null>(null); const [liveBid, setLiveBid] = useState<BidPlacedEvent | null>(null);
  const [pendingBid, setPendingBid] = useState<{ auctionId: string; userId: string; amount: number; buyNowPrice: number } | null>(null);
  const [dismissedOutbid, setDismissedOutbid] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const sessionBid = latestBid?.auctionId === id && latestBid.bidderId === user?.id ? latestBid : null;
  const pushedBid = liveBid?.auctionId.toLowerCase() === id.toLowerCase() &&
    (liveBid.rowVersion ?? -1) >= (auction?.rowVersion ?? 0) ? liveBid : null;
  const newestBid = pushedBid && (pushedBid.rowVersion ?? -1) >= (sessionBid?.rowVersion ?? 0)
    ? pushedBid : sessionBid && sessionBid.rowVersion >= (auction?.rowVersion ?? 0) ? sessionBid : null;
  const scheduledEndAt = newestBid?.scheduledEndAt ?? auction?.scheduledEndAt ?? "";
  const scheduled = currentStatus === "SCHEDULED";
  const pendingApproval = currentStatus === "PENDING_APPROVAL";
  const countdownTarget = scheduled ? auction?.scheduledStartAt ?? "" : currentStatus === "RUNNING" ? scheduledEndAt : "";
  const countdownExpired = Boolean(now && countdownTarget && Date.parse(countdownTarget) <= now);
  const closing = currentStatus === "RUNNING" && countdownExpired;
  const watchResult = (detailEnded || closing) && isAuctionId(id);
  const result = useApiResource(watchResult ? `room-result:${id}:${user?.id ?? "guest"}` : null,
    (signal) => auctionService.result(id, signal).then((response) => response.data), { keepOnError: true });
  const resultPending = result.error instanceof ApiError && result.error.errorCode === "AUCTION_NOT_ENDED";
  const ended = detailEnded || Boolean(result.data);
  const outcome = result.data ? describeOutcome(result.data, user?.id) : null;
  const reloadResult = result.reload;
  const active = Boolean(!ended && now && currentStatus === "RUNNING" && Date.parse(scheduledEndAt) > now);
  const bidChoice = active && pendingBid?.auctionId === id && pendingBid.userId === user?.id ? pendingBid : null;
  const [bidPage, setBidPage] = useState(1);
  const [bidPageSize, setBidPageSize] = useState(10);
  const bids = useApiResource(!ended && isAuctionId(id) ? `bids:${id}:${user?.id ?? "guest"}:${bidPage}:${bidPageSize}` : null, (signal) => auctionService.bids(id, bidPage, signal, bidPageSize).then((response) => response.data), { keepPreviousData: true, keepOnError: true });
  const recentBids = useApiResource(!ended && isAuctionId(id) && bidPage > 1 ? `recent-bids:${id}:${user?.id ?? "guest"}` : null, (signal) => auctionService.bids(id, 1, signal).then((response) => response.data), { keepOnError: true });
  const reloadDetail = detail.reload; const reloadBids = bids.reload; const reloadRecentBids = recentBids.reload;
  const reloadRequirement = requirement.reload; const reloadDeposit = deposit.reload; const reloadWallet = wallet.reload;
  const refreshAuction = useCallback(() => {
    reloadDetail();
    reloadResult();
    reloadBids();
    if (bidPage > 1) reloadRecentBids();
    reloadWallet();
    reloadDeposit();
    reloadRequirement();
    setRefreshSignal((current) => current + 1);
  }, [bidPage, reloadDetail, reloadBids, reloadRecentBids, reloadWallet, reloadDeposit, reloadRequirement, reloadResult]);
  const refreshBidding = useCallback(() => {
    reloadDetail();
    reloadBids();
    if (bidPage > 1) reloadRecentBids();
  }, [bidPage, reloadDetail, reloadBids, reloadRecentBids]);

  const realtime = useAuctionRealtime(isAuctionId(id) ? id : null, {
    onBid: (event) => {
      setLiveBid((previous) => previous?.auctionId === event.auctionId &&
        (previous.rowVersion ?? previous.bidCount) >= (event.rowVersion ?? event.bidCount) ? previous : event);
      refreshBidding();
    },
    onConnected: refreshAuction,
    onStatusChanged: refreshAuction,
    onCancelled: refreshAuction,
  });
  const liveConnected = realtime === "connected";
  useEffect(() => {
    if (!isAuctionId(id)) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (watchResult) {
        if (!result.loading) reloadResult();
        if (!detailEnded && !detail.loading) reloadDetail();
      } else if (!detail.loading) {
        refreshBidding();
      }
    };
    const timer = window.setInterval(refreshWhenVisible, refreshIntervalMs(liveConnected));
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [id, watchResult, detailEnded, detail.loading, result.loading, liveConnected, reloadDetail, reloadResult, refreshBidding]);

  const waitingForOrder = Boolean(outcome?.won && !result.data?.orderId);
  useEffect(() => {
    if (!watchResult || result.loading || !resultPending && !waitingForOrder) return;
    const timer = window.setTimeout(reloadResult, resultPending ? 2_000 : 5_000);
    return () => window.clearTimeout(timer);
  }, [watchResult, result.loading, resultPending, waitingForOrder, result.data, reloadResult]);

  useEffect(() => {
    if (!scheduled || !countdownExpired || detail.loading) return;
    const timer = window.setTimeout(reloadDetail, 2_000);
    return () => window.clearTimeout(timer);
  }, [scheduled, countdownExpired, detail.loading, detail.data, reloadDetail]);

  const recentBidItems = (bidPage === 1 ? bids.data : recentBids.data)?.items;
  const outbid = active && user?.id ? latestOutbid(recentBidItems ?? [], user.id, sessionBid && {
    bidId: sessionBid.bidId, sequenceNo: sessionBid.bidSeq, bidderId: user.id, amount: sessionBid.amount,
  }) : null;
  const outbidKey = outbid ? `${id}:${user?.id}:${outbid.bidId}` : "";
  const outbidOpen = Boolean(outbidKey && outbidKey !== dismissedOutbid && !reportOpen && !busy && !bidChoice);
  const startPrice = auction?.startPriceAmount ?? 0;
  const bidStep = auction?.bidStepAmount ?? 0;
  const hasBids = Boolean(newestBid || auction?.currentPriceAmount != null);
  const currentPrice = newestBid?.currentPriceAmount ?? auction?.currentPriceAmount ?? startPrice;
  const minimumBid = minNextBidAmount(startPrice, bidStep, hasBids ? currentPrice : null);
  const parsedInputAmount = parsePositiveBidInput(amount);
  const bidIncrement = describeBidIncrement({ inputAmount: parsedInputAmount, basePrice: currentPrice, bidStep });
  const amountValue = Number(amount); const validAmount = /^\d+$/.test(amount) && Number.isSafeInteger(amountValue) && amountValue >= minimumBid;
  const imageUrls = [
    auction?.primaryImageUrl,
    ...[...(auction?.images ?? [])].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((image) => image.url),
    // The catalog holds every picture; the auction answer may carry only the main one.
    ...orderedImages(catalogProduct.data?.images).map((image) => image.url),
  ];
  const images = imageUrls.map((url) => resolveImageUrl(url ?? null)).filter((url, index, all): url is string => Boolean(url) && all.indexOf(url) === index);
  const activeImage = selectedImage < images.length ? selectedImage : 0;
  const currentVersion = newestBid?.rowVersion != null ? String(newestBid.rowVersion) : detail.data?.version;
  const canSubmit = active && canBid && deposit.data?.canBid === true && auction?.sellerId !== user?.id && Boolean(currentVersion) && validAmount && !busy;
  const showBuyNow = Boolean(auction && auction.buyNowPriceAmount != null && canOfferBuyNow({ buyNowAvailable: pushedBid?.buyNowAvailable ?? auction.buyNowAvailable, buyNowPriceAmount: auction.buyNowPriceAmount, status: auction.status, sellerId: auction.sellerId, userId: user?.id, canBid }) && active && deposit.data?.canBid !== false);
  function canPlaceBid(bidAmount: number) {
    if (busy) return false;
    let problem = "";
    if (!active) problem = "Phiên không còn nhận lượt đặt giá.";
    else if (!canBid) problem = "Tài khoản này không có quyền đặt giá.";
    else if (deposit.data?.canBid !== true) problem = "Bạn cần có cọc hợp lệ trước khi đặt giá. Hãy kiểm tra trạng thái cọc.";
    else if (auction?.sellerId === user?.id) problem = "Bạn không thể đặt giá cho phiên của mình.";
    else if (!currentVersion) problem = "Chưa thể đặt giá vì phiên chưa có mã phiên bản mới nhất. Hãy tải lại thông tin.";
    else if (!Number.isSafeInteger(bidAmount) || bidAmount < minimumBid) problem = `Giá đặt phải từ ${formatMoney(minimumBid)} trở lên.`;
    setError(problem);
    setSuccess("");
    return !problem;
  }

  async function placeBid(bidAmount: number, version: string) {
    setBusy(true);
    try {
      const placed = await auctionService.placeBid(id, { amount: bidAmount }, version);
      setLatestBid({ ...placed, bidderId: user?.id ?? "" });
      setSuccess("Đã đặt giá thành công.");
      setAmount("");
      refreshAuction();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 409 || cause.status === 412)) {
        setError("Giá phiên vừa thay đổi. Đang tải lại thông tin; hãy kiểm tra trước khi đặt lại giá.");
        refreshAuction();
      } else {
        setError(writeMessage(cause as Error));
      }
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (bidChoice) return;
    const bidAmount = validAmount ? amountValue : NaN;
    if (!canPlaceBid(bidAmount) || !currentVersion) return;

    const buyNowPrice = auction?.buyNowPriceAmount ?? null;
    if (showBuyNow && user?.id && buyNowPrice !== null && shouldOfferBuyNowBeforeBid(currentPrice, bidAmount, buyNowPrice)) {
      setPendingBid({ auctionId: id, userId: user.id, amount: bidAmount, buyNowPrice });
      return;
    }
    void placeBid(bidAmount, currentVersion);
  }

  function continuePendingBid() {
    if (!bidChoice) return;
    setPendingBid(null);
    if (canPlaceBid(bidChoice.amount) && currentVersion) {
      void placeBid(bidChoice.amount, currentVersion);
    }
  }

  if (!isAuctionId(id)) return <NoData title="Mã phiên đấu giá không hợp lệ" />;
  if (detail.error instanceof ApiError && detail.error.status === 404) return <AuctionUnavailableState />;
  return <div className="auction-surface auction-room">
    <PageHeading
      title={auction?.productName ?? "Phòng đấu giá"}
      description={auction ? `Mã phiên ${auction.auctionId}` : detail.error ? undefined : "Đang tải thông tin phiên đấu giá"}
      action={
        <div className="action-row">
          {auction && canWatchAuction({ userId: user?.id, sellerId: auction.sellerId, canBid }) && user && (
            <AuctionWatchButton auctionId={id} userId={user.id} />
          )}
          {auction && (active || scheduled) && user && auction.sellerId !== user.id && canBid && (
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => setReportOpen(true)}
              title="Báo cáo vi phạm phiên đấu giá"
              style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
            >
              <Icon name="flag" size={13} />
              Báo cáo phiên
            </button>
          )}
          <ButtonLink href={ROUTES.auction.index} variant="secondary" small>Quay lại danh sách</ButtonLink>
        </div>
      }
    />
    {detail.error && <ErrorState cause={detail.error} onRetry={refreshAuction} retryLabel="Tải lại phiên" />}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}{success && <p className="form-success" role="status">{success}</p>}{outbid && <Modal open={outbidOpen} title="Bạn vừa bị vượt giá" onClose={() => setDismissedOutbid(outbidKey)}
      footer={<><button type="button" className="button button-secondary" onClick={() => setDismissedOutbid(outbidKey)}>Đóng</button>
        {canBid && deposit.data?.canBid && <button type="button" className="button button-primary" onClick={() => {
          setDismissedOutbid(outbidKey);
          requestAnimationFrame(() => document.getElementById("auction-bid-amount")?.focus());
        }}>Đến ô đặt giá</button>}</>}>
      <div className="auction-price-facts">
        <div><span>Giá dẫn đầu</span><strong>{formatMoney(Math.max(outbid.amount, currentPrice))}</strong></div>
        <div><span>Giá tối thiểu tiếp theo</span><strong>{formatMoney(Math.max(outbid.amount, currentPrice) + bidStep)}</strong></div>
      </div>
    </Modal>}{realtime === "reconnecting" && <p className="auction-action-note" role="status">Mất kết nối cập nhật trực tiếp, đang nối lại. Giá vẫn được làm mới định kỳ.</p>}
    {detail.loading && !auction && !detail.error ? <SkeletonPage variant="detail" label="Đang tải phiên đấu giá…" /> : auction ? <>
      {active && canBid && user && auction.sellerId !== user.id && <AuctionDepositPanel auctionId={id} userId={user.id} requirement={requirement.data ?? null} deposit={deposit.data ?? null} loading={requirement.loading || deposit.loading} error={requirement.error ?? deposit.error} reload={() => { requirement.reload(); deposit.reload(); wallet.reload(); }} wallet={wallet} />}
      <div className="auction-room-grid">
        <div className="auction-room-main">
          <Card className="card-pad">
            <div className="auction-detail-image"><BackendImage src={images[activeImage] ?? null} alt={auction.productName ?? "Sản phẩm đấu giá"} /></div>
            {images.length > 1 && <div className="auction-gallery" aria-label="Ảnh sản phẩm">{images.map((image, index) => <button type="button" key={image} className={activeImage === index ? "auction-gallery-item active" : "auction-gallery-item"} aria-pressed={activeImage === index} aria-label={`Xem ảnh ${index + 1}`} onClick={() => setSelectedImage(index)}><BackendImage src={image} alt="" compact /></button>)}</div>}
            <div className="auction-product-heading"><div style={{ minWidth: 0 }}><h2><TruncatedText text={auction.productName ?? "Sản phẩm chưa có tên"} label="Sản phẩm đấu giá" block /></h2><p>Mã sản phẩm: {auction.productId}</p></div><Badge tone={auctionTone(auction.status)}>{statusLabel(auction.status)}</Badge></div>
            {auction.description && <p className="auction-description">{auction.description}</p>}
            {specificationRows(auction.specifications).length > 0 && <><SectionHeading title="Thông tin sản phẩm" /><dl className="auction-specifications">{specificationRows(auction.specifications).slice(0, 8).map((row) => <div key={row.name}><dt>{row.name}</dt><dd>{row.value}</dd></div>)}</dl></>}
            {auction.sellerId && <p className="auction-seller-reference">Mã người bán: {auction.sellerId}</p>}
          </Card>
          <Card className="card-pad auction-rules"><h2>Quy tắc phiên đấu giá</h2><ul><li>Lượt đặt đầu tiên tối thiểu bằng giá khởi điểm + 1 bước giá; các lượt sau tăng ít nhất 1 bước giá.</li><li>Hạn thanh toán hiển thị sau khi phiên có kết quả.</li><li>Phiên có thể gia hạn {auction.antiSnipingExtensionMinutes} phút/lần, tối đa {auction.maxExtensionCount} lần.</li></ul></Card>
        </div>
        <aside className="auction-room-rail">
          {(showBuyNow || bidChoice) && auction.buyNowPriceAmount != null && (
            <AuctionBuyNowPanel
              key={id}
              auctionId={id}
              price={auction.buyNowPriceAmount}
              available={showBuyNow}
              version={currentVersion}
              reload={refreshAuction}
              availableBalance={wallet.data?.availableBalance}
              authorizedDepositAmount={deposit.data?.status.toUpperCase() === "AUTHORIZED" ? (deposit.data.amount ?? 0) : 0}
              bidChoice={bidChoice}
              onDismissBid={() => setPendingBid(null)}
              onContinueBid={continuePendingBid}
            />
          )}
          {ended || closing ? <Card className="card-pad">
            {ended && outcome && result.data ? (
              user?.id && canBid && auction.sellerId !== user.id
                ? <BuyerAuctionOutcomePanel result={result.data} outcome={outcome} now={now} reload={refreshAuction} />
                : <h2>{currentStatus === "CANCELLED" ? "Phiên đã hủy" : "Phiên đã kết thúc"}</h2>
            )
              : result.error && !resultPending ? <ErrorState cause={result.error} onRetry={refreshAuction} retryLabel="Tải lại kết quả" />
              : <p role="status">Phiên đã hết giờ. Đang xác nhận kết quả…</p>}
            {ended && canBid && <ButtonLink href={ROUTES.buyer.auctionResult(id)} variant="secondary" small>Xem chi tiết kết quả</ButtonLink>}
            {ended && !user && <ButtonLink href={ROUTES.auth.login} variant="secondary" small>Đăng nhập để xem kết quả của bạn</ButtonLink>}
          </Card> : <>
          <Card className="card-pad auction-bid-panel">
            <div className="auction-status-line"><Badge tone={auctionTone(auction.status)}>{statusLabel(auction.status)}</Badge><div><span>{scheduled || pendingApproval ? "Bắt đầu sau" : "Thời gian còn"}</span><strong><Countdown end={scheduled || pendingApproval ? auction.scheduledStartAt : scheduledEndAt} offsetMs={detail.data?.clockOffsetMs} /></strong></div></div>
            <p className="auction-price-label">{hasBids ? "Giá hiện tại" : "Giá khởi điểm (chưa có lượt đặt)"}</p><strong className="auction-live-price">{formatMoney(currentPrice)}</strong>
            <div className="auction-price-facts"><div><span>Giá khởi điểm</span><strong>{formatMoney(auction.startPriceAmount)}</strong></div><div><span>Lượt đặt giá</span><strong>{newestBid?.bidCount ?? auction.bidCount}</strong></div><div><span>Bước giá</span><strong>{formatMoney(auction.bidStepAmount)}</strong></div>{auction.hasReservePrice && <div><span>Giá sàn</span><strong>{auction.isReserveMet ? "Đã đạt" : "Chưa đạt"}</strong></div>}</div>
            {(newestBid?.extensionCount ?? auction.extensionCount) > 0 && <p className="auction-extension-note" role="status">Phiên được gia hạn thêm {auction.antiSnipingExtensionMinutes} phút để nhận lượt đặt giá · lần {newestBid?.extensionCount ?? auction.extensionCount}/{auction.maxExtensionCount}</p>}<div className="auction-schedule-facts"><div><span>Bắt đầu</span><strong>{dateText(auction.scheduledStartAt)}</strong></div><div><span>Kết thúc</span><strong>{dateText(scheduledEndAt)}</strong></div></div>
            {active && <>
              {user && canBid && auction.sellerId !== user.id && (
                <div className="auction-wallet-summary">
                  <div className="ap-wallet-row">
                    <span>Số dư khả dụng</span>
                    <strong>
                      {wallet.loading && !wallet.data ? "Đang tải…" : wallet.data ? formatMoney(wallet.data.availableBalance) : "Không xác định"}
                    </strong>
                  </div>
                  {wallet.data && wallet.data.lockedBalance > 0 && (
                    <small className="ap-wallet-note">
                      Đang giữ cọc: {formatMoney(wallet.data.lockedBalance)}
                    </small>
                  )}
                  {wallet.data && wallet.data.availableBalance < minimumBid && (
                    <small className="ap-wallet-low">
                      <span>Số dư khả dụng đang thấp hơn mức đặt tối thiểu.</span>
                      <Link href={ROUTES.buyer.topUp}>Nạp thêm</Link>
                    </small>
                  )}
                </div>
              )}
              <p className="auction-reputation">Hệ thống kiểm tra điểm uy tín khi đặt giá.</p>
              <div className="auction-quick-bids" role="group" aria-label="Cộng nhanh bước giá">
                {QUICK_BID_STEPS.map((stepsToAdd) => (
                  <button
                    key={stepsToAdd}
                    type="button"
                    className="button button-secondary auction-quick-bid-btn"
                    disabled={!canBid || auction.sellerId === user?.id || busy || bidStep <= 0}
                    onClick={() => {
                      const next = accumulateQuickBid({
                        currentInputAmount: parsedInputAmount,
                        basePrice: currentPrice,
                        bidStep,
                        stepsToAdd,
                      });
                      setAmount(String(next));
                    }}
                  >
                    <span>+{stepsToAdd} bước giá</span>
                    {bidStep > 0 && <small>+{formatMoney(stepsToAdd * bidStep)}</small>}
                  </button>
                ))}
              </div>
              {bidIncrement && (
                <div className="auction-bid-delta" role="status" aria-live="polite">
                  <div className="auction-bid-delta-info">
                    <Badge tone="sky">{bidIncrement.stepsLabel}</Badge>
                    <span>
                      Đang cộng <strong>+{formatMoney(bidIncrement.addedAmount)}</strong> so với {hasBids ? "giá hiện tại" : "giá khởi điểm"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="auction-bid-reset"
                    disabled={busy}
                    onClick={() => setAmount("")}
                  >
                    Đặt lại
                  </button>
                </div>
              )}
              <form onSubmit={(event) => void submit(event)}>
              <label className="field-wrap" htmlFor="auction-bid-amount">Mức giá bạn muốn đặt<input id="auction-bid-amount" className="field" type="number" inputMode="numeric" min={minimumBid} step="1" placeholder={`Tối thiểu ${formatMoney(minimumBid)}`} required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
              {amount && !validAmount && <small className="auction-field-error">Giá tối thiểu là {formatMoney(minimumBid)}.</small>}
              <button className="button button-primary full-width" disabled={!canSubmit}>{busy ? "Đang gửi giá…" : "Đặt giá"}</button>
            </form>
            {!user && <ButtonLink href={ROUTES.auth.login} variant="secondary">Đăng nhập để đặt giá</ButtonLink>}
            {user && !canBid && <p className="auction-action-note">Tài khoản này không có quyền đặt giá.</p>}{user && auction.sellerId === user.id && <p className="auction-action-note">Bạn không thể đặt giá cho phiên của mình.</p>}
            {!currentVersion && <p className="auction-action-note" role="status">Chưa có mã phiên bản mới nhất. Hãy tải lại trước khi đặt giá.</p>}
            </>}
            {pendingApproval && <p className="auction-action-note">Phiên đang chờ Admin/Staff duyệt. Phiên sẽ mở lịch sau khi được phê duyệt.</p>}
            {scheduled && <p className="auction-action-note">Phiên chưa bắt đầu. Bạn có thể đặt giá khi phiên chuyển sang trạng thái đang diễn ra.</p>}
            {(currentStatus === "DRAFT") && <p className="auction-action-note">Phiên này hiện không nhận lượt đặt giá.</p>}
            <button className="button button-secondary button-small auction-refresh" type="button" onClick={refreshAuction}>Tải lại thông tin phiên</button>
          </Card>
          <AuctionBidLeaderboard inRoom auctionId={id} recentBids={recentBidItems} refreshSignal={refreshSignal + (newestBid?.bidCount ?? auction.bidCount)} />
          <Card className="auction-bid-history auction-room-table-card">
            <div className="toolbar auction-room-table-heading">
              <h2>Lịch sử đặt giá</h2><span className="auction-room-table-note">Tự cập nhật</span>
            </div>
            {bids.error && <ErrorState cause={bids.error} onRetry={bids.reload} />}
            {bids.loading && !bids.data && !bids.error ? <LoadingState rows={3} label="Đang tải lịch sử đặt giá…" /> : bids.data?.items.length ? (
              <div className="table-scroll" role="region" aria-label="Lịch sử đặt giá" tabIndex={0}>
                <table className="data-table">
                  <thead><tr><th scope="col">Người tham gia</th><th scope="col" className="text-right">Mức giá</th>
                    <th scope="col">Thời điểm</th><th scope="col">Trạng thái</th></tr></thead>
                  <tbody>{bids.data.items.map((bid) => <tr key={bid.bidId}>
                    <td>{bid.bidderDisplayName}</td>
                    <td className="text-right auction-room-table-amount"><strong>{formatMoney(bid.amount)}</strong></td>
                    <td><time dateTime={bid.placedAt}>{dateText(bid.placedAt)}</time></td>
                    <td><Badge tone={bid.isInvalidated ? "red" : bid.isWinning ? "green" : "slate"}>
                      {bid.isInvalidated ? "Không hợp lệ" : bid.isWinning ? "Dẫn đầu" : bid.isOutbid ? "Đã bị vượt" : "Hợp lệ"}
                    </Badge></td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <NoData title={bids.error ? "Không tải được lịch sử đặt giá" : "Chưa có lượt đặt giá"} />}
            {bids.data && <div className="auction-room-table-footer">
              <PaginationBar pagination={bids.data.pagination} page={bidPage} setPage={setBidPage} loading={bids.loading} onPageSizeChange={(size) => { setBidPage(1); setBidPageSize(size); }} />
            </div>}
          </Card>
          </>}
        </aside>
      </div>
      {auction && (
        <AuctionReportModal
          open={reportOpen && !ended}
          auctionId={id}
          auctionTitle={auction.productName}
          onClose={() => setReportOpen(false)}
          onReported={() => {
            setSuccess("Đã gửi báo cáo vi phạm phiên đấu giá thành công. Quản trị viên sẽ xem xét.");
          }}
        />
      )}
    </> : <NoData title={detail.error ? "Không tải được thông tin phiên" : "Không tìm thấy phiên đấu giá"} />}
  </div>;
}

export function MyAuctionsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const resource = useApiResource(`my-bids:${page}:${pageSize}`, (signal) => auctionService.myBids(page, signal, pageSize).then((response) => response.data), { keepPreviousData: true });
  return <div className="auction-surface">
    <PageHeading title="Lượt đặt giá của tôi" description="Mỗi thẻ là một lượt đặt giá. Mở kết quả để biết bạn có thắng cả phiên hay không." />
    <BuyerAuctionOffers />
    {resource.error && <ErrorState cause={resource.error} onRetry={resource.reload} />}
    {resource.loading && !resource.data ? <LoadingState rows={3} label="Đang tải lượt đặt giá…" /> : resource.data?.items.length ? <div className="auction-list-grid data-state-region" data-refreshing={resource.refreshing ? "true" : undefined}>{resource.data.items.map((item) => <Card className="card-pad auction-my-bid" key={item.bidId}>
      <div className="auction-my-bid-header">
        <h2><TruncatedText text={item.auctionTitle} label="Phiên đấu giá" block /></h2>
        <Badge tone={item.isInvalidated ? "red" : item.isWinning ? "green" : "slate"}>{item.isInvalidated ? "Lượt không hợp lệ" : item.isWinning ? ["ENDED", "SETTLED"].includes(normalizeAuctionStatus(item.status ?? "")) ? "Lượt thắng phiên" : "Lượt đang dẫn đầu" : item.isOutbid ? "Lượt đã bị vượt giá" : statusLabel(item.status)}</Badge>
      </div>
      <dl className="auction-my-bid-facts">
        <div><dt>Giá đã đặt</dt><dd className="auction-my-bid-amount">{formatMoney(item.amount)}</dd></div>
        <div><dt>Thời điểm</dt><dd>{dateText(item.placedAt)}</dd></div>
      </dl>
      <div className="action-row"><ButtonLink href={ROUTES.auction.room(item.auctionId)} small>Xem phiên</ButtonLink><ButtonLink href={ROUTES.buyer.auctionResult(item.auctionId)} variant="secondary" small>Kết quả</ButtonLink></div>
    </Card>)}</div> : !resource.error && <NoData title="Bạn chưa đặt giá phiên nào" />}
    <PaginationBar pagination={resource.data?.pagination} page={page} setPage={setPage} loading={resource.loading} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
  </div>;
}

export function BuyerAuctionResultScreen({ payment = false }: { payment?: boolean }) {
  const id = useAuctionId();
  const { user } = useSession();
  const now = useClock();
  const resource = useApiResource(isAuctionId(id) ? `result:${id}:${user?.id ?? "guest"}` : null, (signal) => auctionService.result(id, signal).then((response) => response.data), { keepOnError: true });
  const result = resource.data;
  const outcome = result ? describeOutcome(result, user?.id) : null;
  const won = Boolean(outcome?.won);
  const orderId = won ? result?.orderId : null;
  const order = useApiResource(orderId ? `auction-order:${orderId}` : null, (signal) => auctionOrderService.detail(orderId ?? "", signal), { keepOnError: true });
  useAuctionStatusRefresh(isAuctionId(id) ? id : null, () => { resource.reload(); order.reload(); });
  const reloadResult = resource.reload;
  useEffect(() => {
    if (!user?.id || !isAuctionId(id)) return;
    window.addEventListener(notificationsChangedEvent, reloadResult);
    return () => window.removeEventListener(notificationsChangedEvent, reloadResult);
  }, [id, user?.id, reloadResult]);
  useEffect(() => {
    if (!won || orderId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reloadResult();
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [won, orderId, reloadResult]);
  const actualOrderStatus = order.data?.status.replace(/[^a-z]/gi, "").toUpperCase();
  const canTrackAuctionShipping = Boolean(
    orderId && actualOrderStatus && ["CONFIRMED", "SELLERACCEPTED", "SHIPPING", "SHIPPED", "DELIVERED", "COMPLETED", "RETURNING", "RETURNED"].includes(actualOrderStatus),
  );
  const auctionTimeline = useApiResource(
    canTrackAuctionShipping && orderId ? `buyer-auction-order-timeline:${orderId}` : null,
    (signal) => fulfillmentService.getAuctionOrderTimeline(orderId ?? "", signal),
  );
  const orderClosed = actualOrderStatus === "CANCELLED" || actualOrderStatus === "CANCELED" || actualOrderStatus === "EXPIRED" || actualOrderStatus === "REFUNDED";
  const closedOrderText = actualOrderStatus === "EXPIRED" ? "hết hạn" : actualOrderStatus === "REFUNDED" ? "đã hoàn tiền" : "đã hủy";
  const checkingOrder = Boolean(orderId && !order.data);
  const deadlinePassed = Boolean(now && result?.paymentDeadlineAt && new Date(result.paymentDeadlineAt).getTime() < now);
  return <div className="auction-surface">
    <PageHeading title={payment ? "Thanh toán đơn đấu giá" : "Kết quả đấu giá"} description={`Phiên ${id}`} action={<button type="button" className="button button-secondary button-small" onClick={() => { resource.reload(); order.reload(); }} disabled={resource.loading && !result && !resource.error}>Kiểm tra lại</button>} />
    {resource.error && <ErrorState cause={resource.error} onRetry={resource.reload} />}
    {resource.loading && !result && !resource.error ? <SkeletonPage variant="detail" label="Đang tải kết quả…" /> : result && outcome ? (
      payment && won && result.orderId ? (
        <AuctionOrderPayment
          orderId={result.orderId}
          auctionId={id}
          deadlinePassed={deadlinePassed}
          paymentDeadlineAt={result.paymentDeadlineAt}
          onOrderChanged={() => { order.reload(); resource.reload(); }}
        />
      ) : (
        <div className="split">
          <Card className="card-pad">
            <Badge tone={won ? "green" : outcome.runnerUp ? "amber" : "slate"}>{statusLabel(result.status)}</Badge>
            <h2>{orderClosed ? `Bạn đã thắng phiên, nhưng đơn ${closedOrderText}` : outcome.title}</h2>
            <div className="info-row"><span>{outcome.runnerUp ? "Giá bạn đã đặt" : "Giá cuối"}</span><strong>{formatMoney(outcome.runnerUp ? result.secondChance?.offerPrice ?? null : result.finalPriceAmount)}</strong></div>
            <div className="info-row"><span>Thời điểm xác định</span><strong>{dateText(result.determinedAt)}</strong></div>
            {won && result.paymentDeadlineAt && <div className="info-row"><span>Hạn thanh toán</span><strong>{dateText(result.paymentDeadlineAt)}</strong></div>}
            {orderClosed && <Notice tone="warning" role="status">Đơn {order.data?.orderNo} {closedOrderText}. Bạn không thể thanh toán đơn này. Trạng thái cọc được hiển thị theo dữ liệu đối soát hiện tại.</Notice>}
            {won && deadlinePassed && !orderClosed && ["AWAITING_WINNER_PAYMENT", "AWAITING_RUNNER_UP_PAYMENT"].includes(result.phase) && <p role="status">Đã quá hạn thanh toán. Vui lòng xem trạng thái đơn hàng.</p>}
            {checkingOrder ? <p role={order.error ? "alert" : "status"}>{order.error ? "Chưa kiểm tra được trạng thái đơn đấu giá. " + message(order.error) : "Đang đối chiếu trạng thái đơn đấu giá…"}</p> : <AuctionResultExtras result={result} showPrivate={won || outcome.runnerUp} won={won} orderStatus={order.data?.status} />}
          </Card>
          <Card className="card-pad">
            <BuyerAuctionOutcomePanel result={result} outcome={outcome} now={now} paymentPage={payment} orderClosed={orderClosed}
              reload={() => { resource.reload(); order.reload(); }} />
            {won && result.orderId ? <>
              <p>{orderClosed ? `Đơn đấu giá ${closedOrderText}. Mở chi tiết để xem trạng thái và khoản cọc.` : "Đơn hàng thắng đấu giá đã được tạo. Kiểm tra số tiền, trạng thái và phương thức thanh toán trong chi tiết đơn hàng."}</p>
              {!payment && (orderClosed || !["AWAITING_WINNER_PAYMENT", "AWAITING_RUNNER_UP_PAYMENT"].includes(result.phase)) &&
                <ButtonLink href={ROUTES.buyer.auctionPayment(id)} variant="secondary">Xem chi tiết đơn</ButtonLink>}
            </> : null}
            <div className="action-row"><ButtonLink href={ROUTES.buyer.auctions} variant="secondary">Đấu giá của tôi</ButtonLink></div>
          </Card>
        </div>
      )
    ) : <NoData title="Chưa có kết quả phiên đấu giá" />}
    {!payment && canTrackAuctionShipping && order.data && (
      <div style={{ marginTop: 18 }}>
        <OrderProgressStepper
          viewer="buyer"
          status={auctionTimeline.data?.currentStatus ?? order.data.status}
          orderNo={order.data.orderNo}
        />
        <Card className="card-pad">
          <TrackingCodeBar
            carrierCode={auctionTimeline.data?.carrierCode}
            carrierName={auctionTimeline.data?.carrierName}
            trackingCode={auctionTimeline.data?.trackingCode}
          />
          <ShipmentTimelineList
            viewer="buyer"
            events={auctionTimeline.data?.timeline ?? []}
            loading={auctionTimeline.loading}
            refreshing={auctionTimeline.loading}
            onRefresh={() => {
              auctionTimeline.reload();
              order.reload();
            }}
            title="Hành trình giao hàng đơn đấu giá"
          />
        </Card>
      </div>
    )}
  </div>;
}







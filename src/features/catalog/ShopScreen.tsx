"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch } from "react";
import { SellerAuctionStats } from "@/features/auction/SellerAuctionStats";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { BackendImage } from "@/components/ui/BackendImage";
import { EmptyState } from "@/components/ui/EmptyState";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { Badge, ButtonLink, Card, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { SwipeCarousel } from "@/components/ui/SwipeCarousel";
import { ROUTES } from "@/constants/routes";
import { auctionService } from "@/features/auction";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import { sellerService } from "@/features/seller/services/seller.service";
import {
  createDefaultAuctionSection,
  normalizeShowcaseConfig,
  resolveShowcaseAuctions,
  SHOWCASE_PRODUCT_BADGE_LABELS,
  SHOWCASE_PRODUCT_BADGE_TONES,
  SHOWCASE_VOUCHER_BADGE_LABELS,
  type SellerShowcaseConfig,
} from "@/features/seller/shop-showcase-state";
import { CatalogScreen } from "./CatalogScreens";
import "./shop-header.css";

type PublicSellerProfile = {
  shopName: string;
  logoUrl?: string | null;
  hotline?: string | null;
  ratingAvg?: number | null;
  totalProducts?: number | null;
  createdAt?: string | null;
};

type ShopPreviewProduct = {
  id: string;
  productId?: string;
  name: string;
  price?: number;
  minPrice?: number | null;
  maxPrice?: number | null;
  primaryImageUrl?: string | null;
  imageUrl?: string;
  brand?: string;
  status?: string;
  categoryId?: string;
  categoryName?: string;
  totalQuantity?: number;
  availableQuantity?: number;
};

function shopProductStatusLabel(product: ShopPreviewProduct): string {
  if (typeof product.availableQuantity === "number") {
    if (product.availableQuantity <= 0) return "Hết hàng";
    return `Còn ${product.availableQuantity.toLocaleString("vi-VN")} sản phẩm`;
  }
  switch ((product.status ?? "").toUpperCase()) {
    case "OUTOFSTOCK":
    case "OUT_OF_STOCK":
      return "Hết hàng";
    case "ACTIVE":
    default:
      return "Đang bán";
  }
}

type ShopPreviewPage = {
  items: ShopPreviewProduct[];
  pagination?: { totalCount?: number };
};

export type ShopMiniTab = "overview" | "products" | "auctions" | "info";

const SHOP_TAB_OPTIONS: ReadonlyArray<{ value: ShopMiniTab; label: string }> = [
  { value: "overview", label: "Dạo shop" },
  { value: "products", label: "Tất cả sản phẩm" },
  { value: "auctions", label: "Đấu giá & Uy tín" },
  { value: "info", label: "Thông tin gian hàng" },
];

const CATALOG_QUERY_KEYS = ["keyword", "categoryId", "sortBy", "minPrice", "maxPrice", "brand", "minRating", "page", "pageSize"];

function resolveInitialTab(rawTab: string | null, hasCatalogFilter: boolean): ShopMiniTab {
  if (rawTab === "overview" || rawTab === "products" || rawTab === "auctions" || rawTab === "info") {
    return rawTab;
  }
  return hasCatalogFilter ? "products" : "overview";
}

type ShopPageState = {
  sellerId: string;
  activeTab: ShopMiniTab;
  copiedHotline: boolean;
  copiedVoucherCode: string | null;
};

type ShopPageAction =
  | { type: "SYNC_ROUTE"; sellerId: string; activeTab: ShopMiniTab }
  | { type: "SET_TAB"; tab: ShopMiniTab }
  | { type: "HOTLINE_COPIED" }
  | { type: "RESET_COPIED" }
  | { type: "VOUCHER_COPIED"; code: string }
  | { type: "RESET_VOUCHER_COPIED" };

function shopPageReducer(state: ShopPageState, action: ShopPageAction): ShopPageState {
  switch (action.type) {
    case "SYNC_ROUTE":
      if (state.sellerId === action.sellerId && state.activeTab === action.activeTab) return state;
      return {
        sellerId: action.sellerId,
        activeTab: action.activeTab,
        copiedHotline: state.sellerId === action.sellerId ? state.copiedHotline : false,
        copiedVoucherCode: state.sellerId === action.sellerId ? state.copiedVoucherCode : null,
      };
    case "SET_TAB":
      return state.activeTab === action.tab ? state : { ...state, activeTab: action.tab };
    case "HOTLINE_COPIED":
      return { ...state, copiedHotline: true };
    case "RESET_COPIED":
      return state.copiedHotline ? { ...state, copiedHotline: false } : state;
    case "VOUCHER_COPIED":
      return { ...state, copiedVoucherCode: action.code };
    case "RESET_VOUCHER_COPIED":
      return state.copiedVoucherCode ? { ...state, copiedVoucherCode: null } : state;
  }
}

type ShopPageContextValue = {
  state: ShopPageState;
  profile: PublicSellerProfile | null;
  showcase: SellerShowcaseConfig | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
};

/**
 * Scoped Parent–Child Context for `/shops/[id]`:
 * - Parent (`ShopScreen`) owns seller profile resource, Shopee-style mini-layout tab (`activeTab`), and clipboard feedback (`copiedHotline`).
 * - Child (`CatalogScreen` with `sellerId`) keeps all filter/sort/pagination state colocated inside its own subtree + URL.
 */
const ShopPageStateContext = createContext<ShopPageContextValue | null>(null);
const ShopPageDispatchContext = createContext<Dispatch<ShopPageAction> | null>(null);

export function useShopPageState() {
  return useContext(ShopPageStateContext);
}

export function useShopPageDispatch() {
  return useContext(ShopPageDispatchContext);
}

function formatJoinedDate(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatAuctionDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function ShopScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sellerId = String(id ?? "");
  const hasCatalogFilter = CATALOG_QUERY_KEYS.some((key) => Boolean(searchParams.get(key)));
  const urlTab = resolveInitialTab(searchParams.get("tab"), hasCatalogFilter);

  const [state, dispatch] = useReducer(shopPageReducer, {
    sellerId,
    activeTab: urlTab,
    copiedHotline: false,
    copiedVoucherCode: null,
  });

  useEffect(() => {
    dispatch({ type: "SYNC_ROUTE", sellerId, activeTab: urlTab });
  }, [sellerId, urlTab]);

  useEffect(() => {
    if (!state.copiedHotline) return;
    const timeout = window.setTimeout(() => dispatch({ type: "RESET_COPIED" }), 2500);
    return () => window.clearTimeout(timeout);
  }, [state.copiedHotline]);

  useEffect(() => {
    if (!state.copiedVoucherCode) return;
    const timeout = window.setTimeout(() => dispatch({ type: "RESET_VOUCHER_COPIED" }), 2500);
    return () => window.clearTimeout(timeout);
  }, [state.copiedVoucherCode]);

  const key = sellerId ? `/api/v1/sellers/${encodeURIComponent(sellerId)}` : null;
  const profile = useApiResource(key, async (signal) => {
    if (!key) throw new Error("Thiếu thông tin gian hàng.");
    return unwrap(await api.get<ApiResponse<PublicSellerProfile> | PublicSellerProfile>(key, { signal }));
  });

  const showcaseKey = sellerId ? `/api/v1/sellers/${encodeURIComponent(sellerId)}/showcase` : null;
  const showcaseResource = useApiResource(showcaseKey, async (signal) => {
    if (!sellerId) return null;
    try {
      return normalizeShowcaseConfig(unwrap(await sellerService.getPublicShowcase(sellerId, signal)));
    } catch {
      return null;
    }
  });

  const shopAuctionsKey =
    sellerId && state.activeTab === "overview"
      ? `/api/v1/auctions?sellerId=${encodeURIComponent(sellerId)}&page=1&pageSize=30`
      : null;
  const shopAuctionsResource = useApiResource(shopAuctionsKey, async (signal) => {
    if (!sellerId || state.activeTab !== "overview") return [];
    try {
      const res = await auctionService.listBySeller(sellerId, 1, 30, "ALL", signal);
      return res.data.items ?? [];
    } catch {
      return [];
    }
  });

  const featuredKey =
    sellerId && state.activeTab === "overview"
      ? `/api/v1/products/search?${new URLSearchParams({ page: "1", pageSize: "24", saleType: "REGULAR", status: "ACTIVE", sellerId })}`
      : null;
  const featuredProducts = useApiResource(featuredKey, async (signal) => {
    if (!featuredKey) return { items: [], totalCount: 0 };
    const result = unwrap(await api.get<ApiResponse<ShopPreviewPage> | ShopPreviewPage>(featuredKey, { signal }));
    const items = (result.items ?? [])
      .filter((item) => !item.status || item.status.toUpperCase() === "ACTIVE")
      .map((item) => ({
        ...item,
        id: item.id ?? item.productId ?? "",
        price: item.minPrice ?? item.price ?? Number.NaN,
        imageUrl: item.primaryImageUrl ?? item.imageUrl,
      }));
    return { items, totalCount: result.pagination?.totalCount ?? items.length };
  });

  const shopName = profile.data?.shopName?.trim();
  const featuredRows = useMemo(() => featuredProducts.data?.items ?? [], [featuredProducts.data]);
  const shopCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of featuredRows) {
      if (item.categoryId && item.categoryName && !map.has(item.categoryId)) {
        map.set(item.categoryId, item.categoryName);
      }
    }
    return [...map.entries()];
  }, [featuredRows]);

  const contextValue = useMemo<ShopPageContextValue>(
    () => ({
      state,
      profile: profile.data,
      showcase: showcaseResource.data,
      loading: profile.loading,
      error: profile.error,
      reload: profile.reload,
    }),
    [state, profile.data, showcaseResource.data, profile.loading, profile.error, profile.reload],
  );

  const showcase = showcaseResource.data;
  const pinnedShowcaseProducts = useMemo(() => {
    if (!showcase?.enabled || !showcase.featuredSection.pinnedProducts.length) return [];
    const byId = new Map(featuredRows.map((item) => [item.id, item]));
    return showcase.featuredSection.pinnedProducts
      .map((pinned) => {
        const product = byId.get(pinned.productId);
        return product ? { pinned, product } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [showcase, featuredRows]);

  const showVoucherHero = Boolean(
    showcase?.enabled &&
      (showcase.voucherSection.description.trim() || showcase.voucherSection.pinnedVouchers.length > 0),
  );

  const activeAuctionSection = useMemo(
    () => (showcase ? (showcase.enabled ? showcase.auctionSection : null) : createDefaultAuctionSection()),
    [showcase],
  );

  const showcaseAuctionSlides = useMemo(() => {
    if (!activeAuctionSection) return [];
    return resolveShowcaseAuctions(shopAuctionsResource.data ?? [], activeAuctionSection).map((auction) => ({
      ...auction,
      id: auction.auctionId,
    }));
  }, [activeAuctionSection, shopAuctionsResource.data]);

  function switchTab(nextTab: ShopMiniTab) {
    dispatch({ type: "SET_TAB", tab: nextTab });
    const base = ROUTES.catalog.shop(sellerId);
    const nextUrl = nextTab === "overview" ? base : `${base}?tab=${nextTab}`;
    router.replace(nextUrl, { scroll: false });
  }

  async function copyHotline(hotline: string) {
    try {
      await navigator.clipboard.writeText(hotline);
      dispatch({ type: "HOTLINE_COPIED" });
    } catch {
      /* Clipboard permission unavailable */
    }
  }

  async function copyVoucherCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      dispatch({ type: "VOUCHER_COPIED", code });
    } catch {
      /* Clipboard permission unavailable */
    }
  }

  return (
    <ShopPageDispatchContext.Provider value={dispatch}>
      <ShopPageStateContext.Provider value={contextValue}>
        <div className="buyer-glass-page public-shop-page">
          <nav className="public-shop-breadcrumb" aria-label="Đường dẫn">
            <Link href={ROUTES.home}>Trang chủ</Link><span aria-hidden="true">/</span>
            <Link href={ROUTES.catalog.shops}>Gian hàng</Link><span aria-hidden="true">/</span>
            <span aria-current="page"><TruncatedText text={shopName || "Gian hàng"} label="Gian hàng" /></span>
          </nav>

          <Card className="shop-head">
            {shopName ? <>
              <div className="shop-head-logo" aria-hidden="true">
                {profile.data?.logoUrl
                  ? <BackendImage src={resolveImageUrl(profile.data.logoUrl)} alt="" compact />
                  : <span>{shopName.charAt(0).toLocaleUpperCase("vi-VN")}</span>}
              </div>
              <div className="shop-head-identity">
                <h1 title={shopName}>{shopName}</h1>
                <div className="shop-head-facts">
                  {typeof profile.data?.ratingAvg === "number" && profile.data.ratingAvg > 0 && <span><strong>★ {profile.data.ratingAvg.toFixed(1)}</strong>/5</span>}
                  {typeof profile.data?.totalProducts === "number" && (profile.data.totalProducts > 0
                    ? <span><strong>{profile.data.totalProducts}</strong> sản phẩm</span>
                    : <span>Chưa có sản phẩm</span>)}
                  <SellerAuctionStats sellerId={sellerId} compact />
                  {profile.data?.hotline && (
                    <span className="shop-head-phone">
                      <a href={`tel:${profile.data.hotline.replace(/\s+/g, "")}`} aria-label={`Gọi gian hàng: ${profile.data.hotline}`}><Icon name="phone" size={15} />{profile.data.hotline}</a>
                      <button
                        type="button"
                        className="shop-head-copy"
                        aria-label="Sao chép số điện thoại"
                        title="Sao chép số điện thoại"
                        onClick={() => void copyHotline(profile.data!.hotline!)}
                      >
                        <Icon name={state.copiedHotline ? "check" : "copy"} size={15} />
                      </button>
                      <span className="shop-head-copied" role="status">{state.copiedHotline ? "Đã sao chép" : ""}</span>
                    </span>
                  )}
                </div>
              </div>
              {profile.data?.totalProducts !== 0 && (
                <button type="button" className="button button-primary shop-head-action" onClick={() => switchTab("products")}>
                  Xem sản phẩm{typeof profile.data?.totalProducts === "number" ? ` (${profile.data.totalProducts})` : ""}
                </button>
              )}
            </> : <div className="shop-head-unavailable">
              <h1>Thông tin gian hàng</h1>
              <p role={profile.error ? "alert" : "status"}>
                {profile.error
                  ? "Chưa tải được tên và thông tin gian hàng. Bạn vẫn có thể xem sản phẩm của gian hàng bên dưới."
                  : "Đang tải thông tin gian hàng…"}
              </p>
              {profile.error && <button type="button" className="button button-secondary button-small" onClick={profile.reload}>Tải lại thông tin</button>}
            </div>}
          </Card>

          <div className="public-shop-tabs">
            <FluidChoiceBar
              options={SHOP_TAB_OPTIONS}
              value={state.activeTab}
              onChange={switchTab}
              ariaLabel="Chuyển khu vực trong gian hàng"
              mode="tabs"
            />
          </div>

          {state.activeTab === "overview" && (
            <div className="public-shop-mini-layout" role="tabpanel" aria-label="Dạo shop">
              {showcaseAuctionSlides.length > 0 && activeAuctionSection && (
                <section className="shop-auction-banner" aria-labelledby="shop-auction-banner-title">
                  <div className="shop-auction-banner-head">
                    <div>
                      <p className="overline">Phiên đấu giá gian hàng</p>
                      <h2 id="shop-auction-banner-title">
                        {activeAuctionSection.title || "Phiên đấu giá hôm nay của gian hàng"}
                      </h2>
                      {activeAuctionSection.description && (
                        <p className="shop-voucher-hero-desc">{activeAuctionSection.description}</p>
                      )}
                    </div>
                    <Badge tone="green">{showcaseAuctionSlides.length} phiên đấu giá</Badge>
                  </div>

                  <SwipeCarousel
                    slides={showcaseAuctionSlides}
                    className="hero-banner shop-auction-carousel"
                    trackClassName="hero-banner-track"
                    ariaLabel="Vuốt ngang để xem các phiên đấu giá của gian hàng"
                    renderSlide={(auction, index, isClone) => {
                      const isRunning = auction.status.toUpperCase() === "RUNNING";
                      return (
                        <article
                          key={`${auction.auctionId}-${index}`}
                          className="hero-banner-link shop-auction-slide"
                          aria-hidden={isClone || undefined}
                        >
                          <div className="hero-banner-image shop-auction-slide-media">
                            <div className="hero-banner-backdrop" aria-hidden="true">
                              <BackendImage src={resolveImageUrl(auction.primaryImageUrl)} alt="" compact />
                            </div>
                            <BackendImage
                              src={resolveImageUrl(auction.primaryImageUrl)}
                              alt={auction.productName ?? "Sản phẩm đấu giá"}
                              compact
                            />
                            <div className="shop-auction-slide-overlay">
                              <div className="shop-auction-slide-info">
                                <div className="shop-featured-badges">
                                  <Badge tone={isRunning ? "green" : "amber"}>
                                    {isRunning ? "Đang diễn ra" : "Sắp mở"}
                                  </Badge>
                                  <Badge tone="slate">{auction.bidCount} lượt đặt giá</Badge>
                                </div>
                                <h3>
                                  <TruncatedText
                                    text={auction.productName ?? "Sản phẩm đấu giá"}
                                    label="Tên phiên đấu giá"
                                    block
                                  />
                                </h3>
                                <p className="shop-auction-slide-meta">
                                  <span>{isRunning ? "Giá hiện tại:" : "Giá khởi điểm:"}</span>
                                  <strong>{formatMoney(auction.currentPriceAmount ?? auction.startPriceAmount)}</strong>
                                  <span>
                                    · {isRunning
                                      ? `Kết thúc ${formatAuctionDateTime(auction.scheduledEndAt)}`
                                      : `Bắt đầu ${formatAuctionDateTime(auction.scheduledStartAt)}`}
                                  </span>
                                </p>
                              </div>
                              <Link
                                href={ROUTES.auction.room(auction.auctionId)}
                                className="button button-primary button-small"
                                tabIndex={isClone ? -1 : undefined}
                              >
                                Xem phiên <Icon name="arrow" size={14} />
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    }}
                  />
                </section>
              )}

              {showVoucherHero && showcase && (
                <Card className="card-pad shop-voucher-hero" aria-label="Ưu đãi và Voucher của gian hàng">
                  <p className="overline">Ưu đãi gian hàng</p>
                  <h2>{showcase.voucherSection.title || "Ưu đãi & Voucher của gian hàng"}</h2>
                  {showcase.voucherSection.description && (
                    <p className="shop-voucher-hero-desc">{showcase.voucherSection.description}</p>
                  )}
                  {showcase.voucherSection.pinnedVouchers.length > 0 && (
                    <div className="shop-voucher-grid">
                      {showcase.voucherSection.pinnedVouchers.map((v) => (
                        <div className="shop-voucher-ticket" key={v.voucherId}>
                          <div className="shop-voucher-ticket-head">
                            <strong>{v.code}</strong>
                            {v.badge && (
                              <Badge tone={v.badge === "HOT" ? "red" : "sky"}>
                                {SHOWCASE_VOUCHER_BADGE_LABELS[v.badge]}
                              </Badge>
                            )}
                          </div>
                          <p>
                            {v.discountType === "Percentage"
                              ? `Giảm ${v.discountValue}%${v.maxDiscountAmount ? ` (tối đa ${formatMoney(v.maxDiscountAmount)})` : ""}`
                              : `Giảm ${formatMoney(v.discountValue)}`}
                          </p>
                          <small>{v.name} · Đơn từ {formatMoney(v.minOrderAmount)}</small>
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={() => void copyVoucherCode(v.code)}
                          >
                            {state.copiedVoucherCode === v.code ? "Đã sao chép mã" : "Sao chép mã"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}

              {pinnedShowcaseProducts.length > 0 && showcase && (
                <section aria-labelledby="shop-pinned-showcase-title">
                  <SectionHeading
                    id="shop-pinned-showcase-title"
                    title={showcase.featuredSection.title || "Sản phẩm Sale & Bán chạy nhất"}
                    hint="Những sản phẩm đang có ưu đãi hoặc nổi bật nhất do gian hàng chọn lọc."
                    action={
                      <button type="button" className="button button-secondary button-small" onClick={() => switchTab("products")}>
                        Xem tất cả sản phẩm <Icon name="arrow" size={14} />
                      </button>
                    }
                  />
                  <div className="product-grid catalog-products">
                    {pinnedShowcaseProducts.map(({ pinned, product }) => {
                      const hasPriceRange = typeof product.maxPrice === "number" && typeof product.price === "number" && product.maxPrice > product.price;
                      const isOutOfStock = typeof product.availableQuantity === "number" && product.availableQuantity <= 0;
                      return (
                        <article className={`product-card${isOutOfStock ? " is-out-of-stock" : ""}`} key={product.id}>
                          <Link href={ROUTES.catalog.product(product.id)} className="product-media">
                            <BackendImage src={resolveImageUrl(product.imageUrl ?? null)} alt={product.name} compact />
                          </Link>
                          <div className="product-body">
                            <div className="shop-featured-badges">
                              <Badge tone={SHOWCASE_PRODUCT_BADGE_TONES[pinned.badge]}>
                                {SHOWCASE_PRODUCT_BADGE_LABELS[pinned.badge]}
                              </Badge>
                              {pinned.voucherCode && <Badge tone="indigo">Mã {pinned.voucherCode}</Badge>}
                            </div>
                            <h3><Link href={ROUTES.catalog.product(product.id)}><TruncatedText text={product.name} label="Tên sản phẩm" block /></Link></h3>
                            <p className={`product-seller${isOutOfStock ? " is-out-of-stock" : ""}`}>{shopProductStatusLabel(product)}</p>
                            <div className="product-bottom">
                              <div className="product-card-price">
                                <span>{hasPriceRange ? "Giá từ" : "Giá bán"}</span>
                                <strong>{formatMoney(product.price ?? Number.NaN)}</strong>
                              </div>
                              <Link aria-label={`Xem ${product.name}`} href={ROUTES.catalog.product(product.id)} className="round-link">
                                <Icon name="arrow" size={18} />
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {shopCategories.length > 0 && (
                <Card className="card-pad">
                  <SectionHeading
                    title="Danh mục trong gian hàng"
                    hint="Chọn nhanh một danh mục để lọc sản phẩm của shop."
                  />
                  <div className="public-shop-cat-pills">
                    {shopCategories.map(([catId, catName]) => (
                      <Link
                        key={catId}
                        className="button button-secondary button-small"
                        href={`${ROUTES.catalog.shop(sellerId)}?tab=products&categoryId=${encodeURIComponent(catId)}`}
                      >
                        {catName}
                      </Link>
                    ))}
                  </div>
                </Card>
              )}

              <section aria-labelledby="shop-featured-products-title">
                <SectionHeading
                  id="shop-featured-products-title"
                  title="Sản phẩm nổi bật của gian hàng"
                  hint={
                    featuredProducts.loading
                      ? "Đang tải sản phẩm của gian hàng…"
                      : `Hiển thị ${Math.min(featuredRows.length, 4)} / ${featuredProducts.data?.totalCount ?? featuredRows.length} sản phẩm đang bán.`
                  }
                  action={
                    <button type="button" className="button button-secondary button-small" onClick={() => switchTab("products")}>
                      Xem tất cả sản phẩm <Icon name="arrow" size={14} />
                    </button>
                  }
                />
                {featuredProducts.error && <ErrorState cause={featuredProducts.error} onRetry={featuredProducts.reload} />}
                {featuredProducts.loading && !featuredRows.length ? (
                  <CardGridSkeleton count={4} label="Đang tải sản phẩm nổi bật…" />
                ) : featuredRows.length > 0 ? (
                  <div className="product-grid catalog-products">
                    {featuredRows.slice(0, 4).map((product) => {
                      const hasPriceRange = typeof product.maxPrice === "number" && typeof product.price === "number" && product.maxPrice > product.price;
                      const metaText = product.brand ?? product.categoryName ?? "";
                      const isOutOfStock = typeof product.availableQuantity === "number" && product.availableQuantity <= 0;
                      return (
                        <article className={`product-card${isOutOfStock ? " is-out-of-stock" : ""}`} key={product.id}>
                          <Link href={ROUTES.catalog.product(product.id)} className="product-media">
                            <BackendImage src={resolveImageUrl(product.imageUrl ?? null)} alt={product.name} compact />
                          </Link>
                          <div className="product-body">
                            <p className="product-category">{metaText ? <TruncatedText text={metaText} label="Thương hiệu / Danh mục" block /> : ""}</p>
                            <h3><Link href={ROUTES.catalog.product(product.id)}><TruncatedText text={product.name} label="Tên sản phẩm" block /></Link></h3>
                            <p className={`product-seller${isOutOfStock ? " is-out-of-stock" : ""}`}>{shopProductStatusLabel(product)}</p>
                            <div className="product-bottom">
                              <div className="product-card-price">
                                <span>{hasPriceRange ? "Giá từ" : "Giá bán"}</span>
                                <strong>{formatMoney(product.price ?? Number.NaN)}</strong>
                              </div>
                              <Link aria-label={`Xem ${product.name}`} href={ROUTES.catalog.product(product.id)} className="round-link">
                                <Icon name="arrow" size={18} />
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : featuredProducts.error ? null : (
                  <EmptyState
                    className="empty-grid"
                    title="Gian hàng chưa có sản phẩm đang bán"
                    description="Bạn có thể xem thông tin gian hàng hoặc khám phá các gian hàng khác trên Nexus."
                    actionLabel="Xem các gian hàng khác"
                    actionHref={ROUTES.catalog.shops}
                  />
                )}
              </section>
            </div>
          )}

          {state.activeTab === "products" && (
            <div className="public-shop-mini-layout" role="tabpanel" aria-label="Tất cả sản phẩm">
              <CatalogScreen sellerId={sellerId} showHeading={false} />
            </div>
          )}

          {state.activeTab === "auctions" && (
            <div className="public-shop-mini-layout" role="tabpanel" aria-label="Đấu giá và uy tín">
              <Card className="card-pad">
                <SectionHeading
                  title="Hoạt động đấu giá & Độ tin cậy"
                  hint="Thống kê thực tế ghi nhận từ hệ thống đấu giá Nexus."
                  action={<ButtonLink href={ROUTES.auction.index} variant="secondary" small>Mở sàn đấu giá</ButtonLink>}
                />
                <div className="public-shop-info-grid">
                  <div>
                    <Badge tone="sky">Đánh giá gian hàng</Badge>
                    <p style={{ marginTop: 10 }}>
                      {typeof profile.data?.ratingAvg === "number" && profile.data.ratingAvg > 0
                        ? `★ ${profile.data.ratingAvg.toFixed(1)} / 5.0`
                        : "Chưa có đánh giá trung bình."}
                    </p>
                  </div>
                  <div>
                    <Badge tone="green">Thống kê phiên đấu giá</Badge>
                    <div style={{ marginTop: 10 }}>
                      <SellerAuctionStats sellerId={sellerId} />
                      <p className="status-note">Chỉ hiển thị thống kê đấu giá khi gian hàng có lịch sử phiên đã quyết toán trên hệ thống.</p>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {state.activeTab === "info" && (
            <div className="public-shop-mini-layout" role="tabpanel" aria-label="Thông tin gian hàng">
              <div className="public-shop-info-grid">
                <Card className="card-pad">
                  <SectionHeading title="Hồ sơ gian hàng" />
                  <dl className="seller-shop-facts">
                    <div><dt>Tên gian hàng</dt><dd>{shopName || "—"}</dd></div>
                    <div><dt>Mã người bán</dt><dd>{sellerId || "—"}</dd></div>
                    <div>
                      <dt>Đánh giá</dt>
                      <dd>
                        {typeof profile.data?.ratingAvg === "number" && profile.data.ratingAvg > 0
                          ? `★ ${profile.data.ratingAvg.toFixed(1)} / 5`
                          : "Chưa có đánh giá"}
                      </dd>
                    </div>
                    <div>
                      <dt>Tổng sản phẩm</dt>
                      <dd>{typeof profile.data?.totalProducts === "number" ? `${profile.data.totalProducts} sản phẩm` : "—"}</dd>
                    </div>
                    <div><dt>Tham gia Nexus</dt><dd>{formatJoinedDate(profile.data?.createdAt)}</dd></div>
                    <div>
                      <dt>Hotline</dt>
                      <dd>
                        {profile.data?.hotline ? (
                          <span className="action-row">
                            <span>{profile.data.hotline}</span>
                            <button
                              type="button"
                              className="button button-secondary button-small"
                              onClick={() => void copyHotline(profile.data!.hotline!)}
                            >
                              {state.copiedHotline ? "Đã sao chép" : "Sao chép"}
                            </button>
                          </span>
                        ) : "Chưa công khai"}
                      </dd>
                    </div>
                  </dl>
                </Card>

                <Card className="card-pad">
                  <SectionHeading title="Cam kết & Mua sắm tại gian hàng" />
                  <dl className="seller-shop-facts">
                    <div><dt>Thanh toán</dt><dd>Bảo vệ giao dịch qua Ví Nexus (Escrow)</dd></div>
                    <div><dt>Vận chuyển</dt><dd>Theo dõi vận đơn trực tiếp qua GHN</dd></div>
                    <div><dt>Gộp đơn cùng shop</dt><dd>Thêm nhiều sản phẩm từ cùng gian hàng vào giỏ trước khi báo giá</dd></div>
                  </dl>
                  <div className="seller-shop-shortcuts">
                    <button type="button" className="button button-primary button-small" onClick={() => switchTab("products")}>
                      Xem tất cả sản phẩm
                    </button>
                    <ButtonLink href={ROUTES.buyer.cart} variant="secondary" small>Mở giỏ hàng</ButtonLink>
                    <ButtonLink href={ROUTES.catalog.shops} variant="secondary" small>Khám phá gian hàng khác</ButtonLink>
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>
      </ShopPageStateContext.Provider>
    </ShopPageDispatchContext.Provider>
  );
}

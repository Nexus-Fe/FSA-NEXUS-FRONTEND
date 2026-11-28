"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch } from "react";
import { SellerAuctionStats } from "@/features/auction/SellerAuctionStats";
import { useParams } from "next/navigation";
import { BackendImage } from "@/components/ui/BackendImage";
import { Card, TruncatedText } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { resolveImageUrl } from "@/lib/presentation";
import { CatalogScreen } from "./CatalogScreens";

type PublicSellerProfile = {
  shopName: string;
  logoUrl?: string | null;
  hotline?: string | null;
  ratingAvg?: number | null;
  totalProducts?: number | null;
};

type ShopPageState = {
  sellerId: string;
  copiedHotline: boolean;
};

type ShopPageAction =
  | { type: "SYNC_SELLER"; sellerId: string }
  | { type: "HOTLINE_COPIED" }
  | { type: "RESET_COPIED" };

function shopPageReducer(state: ShopPageState, action: ShopPageAction): ShopPageState {
  switch (action.type) {
    case "SYNC_SELLER":
      if (state.sellerId === action.sellerId) return state;
      return { sellerId: action.sellerId, copiedHotline: false };
    case "HOTLINE_COPIED":
      return { ...state, copiedHotline: true };
    case "RESET_COPIED":
      return state.copiedHotline ? { ...state, copiedHotline: false } : state;
  }
}

type ShopPageContextValue = {
  state: ShopPageState;
  profile: PublicSellerProfile | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
};

/**
 * Scoped Parent–Child Context for `/shops/[id]`:
 * - Parent (`ShopScreen`) owns the seller profile resource and page-level interaction state (`copiedHotline`).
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

export function ShopScreen() {
  const { id } = useParams<{ id: string }>();
  const sellerId = String(id ?? "");
  const [state, dispatch] = useReducer(shopPageReducer, { sellerId, copiedHotline: false });

  useEffect(() => {
    dispatch({ type: "SYNC_SELLER", sellerId });
  }, [sellerId]);

  useEffect(() => {
    if (!state.copiedHotline) return;
    const timeout = window.setTimeout(() => dispatch({ type: "RESET_COPIED" }), 2500);
    return () => window.clearTimeout(timeout);
  }, [state.copiedHotline]);

  const key = sellerId ? `/api/v1/sellers/${encodeURIComponent(sellerId)}` : null;
  const profile = useApiResource(key, async (signal) => {
    if (!key) throw new Error("Thiếu thông tin gian hàng.");
    return unwrap(await api.get<ApiResponse<PublicSellerProfile> | PublicSellerProfile>(key, { signal }));
  });
  const shopName = profile.data?.shopName?.trim();

  const contextValue = useMemo<ShopPageContextValue>(
    () => ({
      state,
      profile: profile.data,
      loading: profile.loading,
      error: profile.error,
      reload: profile.reload,
    }),
    [state, profile.data, profile.loading, profile.error, profile.reload],
  );

  async function copyHotline(hotline: string) {
    try {
      await navigator.clipboard.writeText(hotline);
      dispatch({ type: "HOTLINE_COPIED" });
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

          <Card className="card-pad public-shop-profile">
            {shopName ? <>
              <div className="public-shop-logo" aria-hidden="true">
                {profile.data?.logoUrl
                  ? <BackendImage src={resolveImageUrl(profile.data.logoUrl)} alt="" compact />
                  : <span>{shopName.charAt(0).toLocaleUpperCase("vi-VN")}</span>}
              </div>
              <div className="public-shop-identity">
                <p className="overline">Gian hàng trên Nexus</p>
                <h1><TruncatedText text={shopName} label="Tên gian hàng" block /></h1>
                <p>Khám phá các sản phẩm đang được bán tại gian hàng này.</p>
                <div className="product-detail-seller-facts">
                  {typeof profile.data?.ratingAvg === "number" && profile.data.ratingAvg > 0 && <span>★ {profile.data.ratingAvg.toFixed(1)}/5</span>}
                  {typeof profile.data?.totalProducts === "number" && <span>{profile.data.totalProducts} sản phẩm</span>}
                </div>
                <SellerAuctionStats sellerId={sellerId} />
                {profile.data?.hotline && (
                  <p className="public-shop-contact">
                    Liên hệ gian hàng: <strong>{profile.data.hotline}</strong>{" "}
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => void copyHotline(profile.data!.hotline!)}
                    >
                      {state.copiedHotline ? "Đã sao chép" : "Sao chép"}
                    </button>
                  </p>
                )}
              </div>
              <a className="button button-primary public-shop-action" href="#catalog-results">Xem sản phẩm</a>
            </> : <div className="public-shop-unavailable">
              <p className="overline">Gian hàng trên Nexus</p>
              <h1>Thông tin gian hàng</h1>
              <p role={profile.error ? "alert" : "status"}>
                {profile.error
                  ? "Chưa tải được tên và thông tin gian hàng. Bạn vẫn có thể xem sản phẩm của gian hàng bên dưới."
                  : "Đang tải thông tin gian hàng…"}
              </p>
              {profile.error && <button type="button" className="button button-secondary button-small" onClick={profile.reload}>Tải lại thông tin</button>}
            </div>}
          </Card>

          <CatalogScreen sellerId={sellerId} showHeading={false} />
        </div>
      </ShopPageStateContext.Provider>
    </ShopPageDispatchContext.Provider>
  );
}

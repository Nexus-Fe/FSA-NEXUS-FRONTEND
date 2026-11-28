export type ShowcaseProductBadge = "SALE" | "PROMO" | "BESTSELLER" | "NEW";
export type ShowcaseVoucherBadge = "NEW" | "HOT" | "LIMITED";

export const MAX_PINNED_PRODUCTS = 6;
export const MAX_PINNED_VOUCHERS = 6;

export const SHOWCASE_PRODUCT_BADGE_LABELS: Record<ShowcaseProductBadge, string> = {
  SALE: "Đang Sale",
  PROMO: "Khuyến mãi",
  BESTSELLER: "Bán chạy",
  NEW: "Mới về",
};

export const SHOWCASE_PRODUCT_BADGE_TONES: Record<ShowcaseProductBadge, "red" | "amber" | "green" | "sky"> = {
  SALE: "red",
  PROMO: "amber",
  BESTSELLER: "green",
  NEW: "sky",
};

export const SHOWCASE_VOUCHER_BADGE_LABELS: Record<ShowcaseVoucherBadge, string> = {
  NEW: "Mới",
  HOT: "Hot",
  LIMITED: "Có hạn",
};

export type SellerShowcasePinnedVoucher = {
  voucherId: string;
  code: string;
  name: string;
  scopeType: string;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number | null;
  endsAt?: string | null;
  badge?: ShowcaseVoucherBadge | null;
};

export type SellerShowcaseVoucherSection = {
  title: string;
  description: string;
  pinnedVouchers: SellerShowcasePinnedVoucher[];
};

export type SellerShowcasePinnedProduct = {
  productId: string;
  badge: ShowcaseProductBadge;
  voucherCode?: string | null;
};

export type SellerShowcaseFeaturedSection = {
  title: string;
  pinnedProducts: SellerShowcasePinnedProduct[];
};

export type SellerShowcaseConfig = {
  enabled: boolean;
  voucherSection: SellerShowcaseVoucherSection;
  featuredSection: SellerShowcaseFeaturedSection;
  updatedAt?: string | null;
};

export function createEmptyShowcaseConfig(): SellerShowcaseConfig {
  return {
    enabled: true,
    voucherSection: {
      title: "Ưu đãi & Voucher của gian hàng",
      description: "",
      pinnedVouchers: [],
    },
    featuredSection: {
      title: "Sản phẩm Sale & Bán chạy nhất",
      pinnedProducts: [],
    },
    updatedAt: null,
  };
}

function normalizeProductBadge(raw?: string | null): ShowcaseProductBadge {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "SALE" || upper === "PROMO" || upper === "BESTSELLER" || upper === "NEW") {
    return upper;
  }
  return "SALE";
}

function normalizeVoucherBadge(raw?: string | null): ShowcaseVoucherBadge | null {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "NEW" || upper === "HOT" || upper === "LIMITED") {
    return upper;
  }
  return null;
}

export function normalizeShowcaseConfig(raw?: Partial<SellerShowcaseConfig> | null): SellerShowcaseConfig {
  const fallback = createEmptyShowcaseConfig();
  if (!raw || typeof raw !== "object") return fallback;

  const rawVouchers = Array.isArray(raw.voucherSection?.pinnedVouchers) ? raw.voucherSection.pinnedVouchers : [];
  const rawProducts = Array.isArray(raw.featuredSection?.pinnedProducts) ? raw.featuredSection.pinnedProducts : [];

  return {
    enabled: raw.enabled !== false,
    voucherSection: {
      title: typeof raw.voucherSection?.title === "string" ? raw.voucherSection.title : fallback.voucherSection.title,
      description: typeof raw.voucherSection?.description === "string" ? raw.voucherSection.description : "",
      pinnedVouchers: rawVouchers
        .filter((v) => v && typeof v.voucherId === "string" && typeof v.code === "string")
        .slice(0, MAX_PINNED_VOUCHERS)
        .map((v) => ({
          ...v,
          badge: normalizeVoucherBadge(v.badge),
        })),
    },
    featuredSection: {
      title: typeof raw.featuredSection?.title === "string" ? raw.featuredSection.title : fallback.featuredSection.title,
      pinnedProducts: rawProducts
        .filter((p) => p && typeof p.productId === "string")
        .slice(0, MAX_PINNED_PRODUCTS)
        .map((p) => ({
          productId: p.productId,
          badge: normalizeProductBadge(p.badge),
          voucherCode: typeof p.voucherCode === "string" && p.voucherCode.trim() ? p.voucherCode.trim() : null,
        })),
    },
    updatedAt: raw.updatedAt ?? null,
  };
}

export function moveArrayItem<T>(items: readonly T[], index: number, direction: "up" | "down"): T[] {
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [picked] = next.splice(index, 1);
  next.splice(target, 0, picked);
  return next;
}

export type ShopShowcaseState = {
  config: SellerShowcaseConfig;
  baseline: SellerShowcaseConfig;
  dirty: boolean;
  saving: boolean;
  saved: string;
  error: string;
};

export type ShopShowcaseAction =
  | { type: "HYDRATE"; config: SellerShowcaseConfig }
  | { type: "TOGGLE_ENABLED"; enabled: boolean }
  | { type: "SET_VOUCHER_TITLE"; title: string }
  | { type: "SET_VOUCHER_DESCRIPTION"; description: string }
  | { type: "TOGGLE_PIN_VOUCHER"; voucher: SellerShowcasePinnedVoucher }
  | { type: "MOVE_VOUCHER"; index: number; direction: "up" | "down" }
  | { type: "SET_VOUCHER_BADGE"; voucherId: string; badge: ShowcaseVoucherBadge | null }
  | { type: "SET_FEATURED_TITLE"; title: string }
  | { type: "TOGGLE_PIN_PRODUCT"; productId: string; defaultVoucherCode?: string | null }
  | { type: "MOVE_PRODUCT"; index: number; direction: "up" | "down" }
  | { type: "SET_PRODUCT_BADGE"; productId: string; badge: ShowcaseProductBadge }
  | { type: "SET_PRODUCT_VOUCHER"; productId: string; voucherCode: string | null }
  | { type: "SAVE_START" }
  | { type: "SAVE_SUCCESS"; config: SellerShowcaseConfig; message: string }
  | { type: "SAVE_ERROR"; message: string }
  | { type: "CLEAR_SAVED" }
  | { type: "RESET_DRAFT" };

export function createInitialShopShowcaseState(): ShopShowcaseState {
  const initial = createEmptyShowcaseConfig();
  return {
    config: initial,
    baseline: initial,
    dirty: false,
    saving: false,
    saved: "",
    error: "",
  };
}

export function shopShowcaseReducer(state: ShopShowcaseState, action: ShopShowcaseAction): ShopShowcaseState {
  switch (action.type) {
    case "HYDRATE": {
      if (state.dirty) return state;
      const normalized = normalizeShowcaseConfig(action.config);
      return { ...state, config: normalized, baseline: normalized, dirty: false, error: "" };
    }
    case "TOGGLE_ENABLED":
      return { ...state, config: { ...state.config, enabled: action.enabled }, dirty: true, saved: "", error: "" };
    case "SET_VOUCHER_TITLE":
      return {
        ...state,
        config: { ...state.config, voucherSection: { ...state.config.voucherSection, title: action.title } },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SET_VOUCHER_DESCRIPTION":
      return {
        ...state,
        config: { ...state.config, voucherSection: { ...state.config.voucherSection, description: action.description } },
        dirty: true,
        saved: "",
        error: "",
      };
    case "TOGGLE_PIN_VOUCHER": {
      const current = state.config.voucherSection.pinnedVouchers;
      const exists = current.some((v) => v.voucherId === action.voucher.voucherId);
      if (exists) {
        return {
          ...state,
          config: {
            ...state.config,
            voucherSection: {
              ...state.config.voucherSection,
              pinnedVouchers: current.filter((v) => v.voucherId !== action.voucher.voucherId),
            },
          },
          dirty: true,
          saved: "",
          error: "",
        };
      }
      if (current.length >= MAX_PINNED_VOUCHERS) {
        return { ...state, error: `Bạn chỉ có thể ghim tối đa ${MAX_PINNED_VOUCHERS} voucher lên đầu gian hàng.` };
      }
      return {
        ...state,
        config: {
          ...state.config,
          voucherSection: {
            ...state.config.voucherSection,
            pinnedVouchers: [...current, action.voucher],
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    }
    case "MOVE_VOUCHER":
      return {
        ...state,
        config: {
          ...state.config,
          voucherSection: {
            ...state.config.voucherSection,
            pinnedVouchers: moveArrayItem(state.config.voucherSection.pinnedVouchers, action.index, action.direction),
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SET_VOUCHER_BADGE":
      return {
        ...state,
        config: {
          ...state.config,
          voucherSection: {
            ...state.config.voucherSection,
            pinnedVouchers: state.config.voucherSection.pinnedVouchers.map((v) =>
              v.voucherId === action.voucherId ? { ...v, badge: action.badge } : v,
            ),
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SET_FEATURED_TITLE":
      return {
        ...state,
        config: { ...state.config, featuredSection: { ...state.config.featuredSection, title: action.title } },
        dirty: true,
        saved: "",
        error: "",
      };
    case "TOGGLE_PIN_PRODUCT": {
      const current = state.config.featuredSection.pinnedProducts;
      const exists = current.some((p) => p.productId === action.productId);
      if (exists) {
        return {
          ...state,
          config: {
            ...state.config,
            featuredSection: {
              ...state.config.featuredSection,
              pinnedProducts: current.filter((p) => p.productId !== action.productId),
            },
          },
          dirty: true,
          saved: "",
          error: "",
        };
      }
      if (current.length >= MAX_PINNED_PRODUCTS) {
        return { ...state, error: `Bạn chỉ có thể ghim tối đa ${MAX_PINNED_PRODUCTS} sản phẩm nổi bật lên đầu gian hàng.` };
      }
      return {
        ...state,
        config: {
          ...state.config,
          featuredSection: {
            ...state.config.featuredSection,
            pinnedProducts: [
              ...current,
              { productId: action.productId, badge: "SALE", voucherCode: action.defaultVoucherCode ?? null },
            ],
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    }
    case "MOVE_PRODUCT":
      return {
        ...state,
        config: {
          ...state.config,
          featuredSection: {
            ...state.config.featuredSection,
            pinnedProducts: moveArrayItem(state.config.featuredSection.pinnedProducts, action.index, action.direction),
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SET_PRODUCT_BADGE":
      return {
        ...state,
        config: {
          ...state.config,
          featuredSection: {
            ...state.config.featuredSection,
            pinnedProducts: state.config.featuredSection.pinnedProducts.map((p) =>
              p.productId === action.productId ? { ...p, badge: action.badge } : p,
            ),
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SET_PRODUCT_VOUCHER":
      return {
        ...state,
        config: {
          ...state.config,
          featuredSection: {
            ...state.config.featuredSection,
            pinnedProducts: state.config.featuredSection.pinnedProducts.map((p) =>
              p.productId === action.productId ? { ...p, voucherCode: action.voucherCode?.trim() || null } : p,
            ),
          },
        },
        dirty: true,
        saved: "",
        error: "",
      };
    case "SAVE_START":
      return { ...state, saving: true, error: "", saved: "" };
    case "SAVE_SUCCESS": {
      const normalized = normalizeShowcaseConfig(action.config);
      return {
        ...state,
        config: normalized,
        baseline: normalized,
        dirty: false,
        saving: false,
        error: "",
        saved: action.message,
      };
    }
    case "SAVE_ERROR":
      return { ...state, saving: false, error: action.message };
    case "CLEAR_SAVED":
      return state.saved ? { ...state, saved: "" } : state;
    case "RESET_DRAFT":
      return { ...state, config: state.baseline, dirty: false, error: "", saved: "" };
  }
}


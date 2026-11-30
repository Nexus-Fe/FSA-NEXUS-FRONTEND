import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import type { Cart, Order } from "../types";

export const CART_CHANGED_EVENT = "nexus:cart-changed";

let bootstrappedUserId: string | null = null;
let cachedCartCount: number | null = null;

function computeCartCount(cart: Cart | null | undefined): number {
  if (!cart) return 0;
  if (Array.isArray(cart.items)) {
    return cart.items.length;
  }
  return typeof cart.itemCount === "number" ? cart.itemCount : 0;
}

export function getCachedCartCount(): number | null {
  return cachedCartCount;
}

export function notifyCartChanged(count?: number | null): void {
  if (count !== undefined) {
    cachedCartCount = count;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT, { detail: { count: cachedCartCount } }));
  }
}

export function resetCartBootstrap(): void {
  bootstrappedUserId = null;
  cachedCartCount = null;
  notifyCartChanged(null);
}

/** Fetches the active cart once per web entry for the signed-in user. */
export async function ensureCartFetchedOnEntry(userId: string): Promise<Cart | null> {
  if (!userId || bootstrappedUserId === userId) {
    return null;
  }
  bootstrappedUserId = userId;
  try {
    const cart = unwrap(await api.get<ApiResponse<Cart> | Cart>("/api/v1/carts/me"));
    notifyCartChanged(computeCartCount(cart));
    return cart;
  } catch {
    // Do not break header rendering if cart endpoint temporarily fails; allow CartScreen to retry.
    return null;
  }
}

export const commerceService = {
  async getCart(): Promise<Cart> {
    const cart = unwrap(await api.get<ApiResponse<Cart> | Cart>("/api/v1/carts/me"));
    notifyCartChanged(computeCartCount(cart));
    return cart;
  },
  async addCartItem(input: { skuId: string; productId?: string; quantity: number }): Promise<void> {
    await api.post<unknown>("/api/v1/carts/me/items", input);
    try {
      const cart = unwrap(await api.get<ApiResponse<Cart> | Cart>("/api/v1/carts/me"));
      notifyCartChanged(computeCartCount(cart));
    } catch {
      notifyCartChanged();
    }
  },
  async getOrderById(id: string, signal?: AbortSignal): Promise<{ data: Order }> {
    const result = await api.get<ApiResponse<Order> | Order>(`/api/v1/orders/${encodeURIComponent(id)}`, { signal });
    return { data: unwrap(result) };
  },
};

"use client";

import { clearApiResourceCache } from "./use-api-resource";

export type ApiResponse<T> = {
  success: true;
  statusCode: number;
  message?: string | null;
  data: T;
  traceId?: string;
  timestamp?: string;
};

/** Gỡ phong bì `{ data }` của Gateway; trả nguyên giá trị nếu response không có phong bì. */
export function unwrap<T>(response: ApiResponse<T> | T): T {
  return response && typeof response === "object" && "data" in response ? (response as ApiResponse<T>).data : (response as T);
}

export type ApiProblem = {
  status?: number;
  title?: string;
  detail?: string;
  message?: string;
  errorCode?: string;
  errors?: Record<string, string[]>;
  traceId?: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly payload: unknown,
    readonly errorCode?: string,
    readonly traceId?: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type ApiRequestOptions = Omit<RequestInit, "body" | "method"> & {
  body?: BodyInit | Record<string, unknown> | null;
  skipRefresh?: boolean;
};

const SESSION_ACCESS_KEY = "nexus_access_token";
const SESSION_REFRESH_KEY = "nexus_refresh_token";
const SESSION_ROLES_KEY = "nexus_session_roles";
const ACCOUNT_CHECK_TTL_MS = 30_000;
let refreshInFlight: { token: string; promise: Promise<string | null> } | null = null;
let accountCheckInFlight: { token: string; promise: Promise<void> } | null = null;
let meGetInFlight: { token: string | null; promise: Promise<{ data: unknown; headers: Headers }> } | null = null;
let lastAccountVerified: { token: string; verifiedAt: number } | null = null;
let lastAccountCheckFailed: { token: string; failedAt: number } | null = null;
let lastRefreshedAccessToken: string | null = null;
export const SESSION_INVALIDATED_EVENT = "nexus:session-invalidated";

function getStoredToken(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function getStoredAccessToken(): string | null {
  return getStoredToken(SESSION_ACCESS_KEY);
}

export function isAccountCheckRecent(): boolean {
  const token = getStoredToken(SESSION_ACCESS_KEY);
  if (!token) return false;
  const now = Date.now();
  if (
    lastAccountVerified &&
    lastAccountVerified.token === token &&
    now - lastAccountVerified.verifiedAt < ACCOUNT_CHECK_TTL_MS
  ) {
    return true;
  }
  if (
    lastAccountCheckFailed &&
    lastAccountCheckFailed.token === token &&
    now - lastAccountCheckFailed.failedAt < ACCOUNT_CHECK_TTL_MS
  ) {
    return true;
  }
  return false;
}

function parseJwtPayload(token?: string | null): Record<string, unknown> | null {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonPayload = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonPayload);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function rolesFromPayload(payload: Record<string, unknown>): string[] {
  const claim =
    payload.roles ??
    payload.role ??
    payload.Roles ??
    payload.Role ??
    payload["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"] ??
    payload["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role"];
  if (Array.isArray(claim)) return claim.map((r) => String(r).trim()).filter(Boolean);
  if (typeof claim === "string" && claim.trim()) return [claim.trim()];
  return [];
}

export function extractRolesFromToken(token?: string | null): string[] {
  const payload = parseJwtPayload(token);
  return payload ? rolesFromPayload(payload) : [];
}

export type JwtUserClaims = {
  id: string;
  email: string;
  displayName?: string | null;
  username?: string | null;
  roles: string[];
};

export function extractUserFromToken(token?: string | null): JwtUserClaims | null {
  const payload = parseJwtPayload(token);
  if (!payload) return null;

  const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp);
  if (Number.isFinite(exp) && exp * 1000 <= Date.now()) {
    return null;
  }

  const rawId = payload.sub ?? payload.userId ?? payload.id;
  const rawEmail =
    payload.email ??
    payload["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"];

  const id = typeof rawId === "string" ? rawId.trim() : "";
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  if (!id || !email) return null;

  const rawName = payload.name ?? payload.displayName ?? payload.unique_name;
  const rawUsername = payload.username ?? payload.preferred_username;
  return {
    id,
    email,
    displayName: typeof rawName === "string" && rawName.trim() ? rawName.trim() : null,
    username: typeof rawUsername === "string" && rawUsername.trim() ? rawUsername.trim() : null,
    roles: rolesFromPayload(payload),
  };
}


export function saveSessionTokens(accessToken: string, refreshToken: string, _roles?: string[]): void {
  void _roles;
  lastAccountVerified = null;
  lastAccountCheckFailed = null;
  lastRefreshedAccessToken = null;
  meGetInFlight = null;
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_ACCESS_KEY, accessToken);
  window.localStorage.setItem(SESSION_REFRESH_KEY, refreshToken);
  // Remove legacy role data. UI permissions come from the authenticated /me response.
  window.localStorage.removeItem(SESSION_ROLES_KEY);

}

export function saveSessionRoles(_roles: string[]): void {
  void _roles;
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_ROLES_KEY);
}

export function getStoredRoles(): string[] {
  // Kept for existing callers; a browser-stored role must never grant UI access.
  return [];
}

export function clearSessionTokens(): void {
  lastAccountVerified = null;
  lastAccountCheckFailed = null;
  lastRefreshedAccessToken = null;
  meGetInFlight = null;
  clearApiResourceCache();
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_ACCESS_KEY);
  window.localStorage.removeItem(SESSION_REFRESH_KEY);
  window.localStorage.removeItem(SESSION_ROLES_KEY);
  try {
    window.sessionStorage?.clear();
  } catch {
    // Ignore sessionStorage errors
  }
}

function invalidateSession(): void {
  clearSessionTokens();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_INVALIDATED_EVENT));
}

export function hasRefreshToken(): boolean {
  return Boolean(getStoredToken(SESSION_REFRESH_KEY));
}

export function getRefreshToken(): string | null {
  return getStoredToken(SESSION_REFRESH_KEY);
}

function readField(value: unknown, key: keyof ApiProblem): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field : undefined;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("json")) {
    try {
      return await response.json();
    } catch {
      return undefined;
    }
  }
  const text = await response.text();
  return text || undefined;
}

function toError(response: Response, payload: unknown): ApiError {
  const message =
    readField(payload, "detail") ??
    readField(payload, "title") ??
    readField(payload, "message") ??
    `Yêu cầu thất bại (HTTP ${response.status}).`;
  const errors =
    typeof payload === "object" && payload !== null && "errors" in payload
      ? (payload as ApiProblem).errors
      : undefined;

  return new ApiError(
    message,
    response.status,
    payload,
    readField(payload, "errorCode"),
    readField(payload, "traceId") ?? response.headers.get("x-trace-id") ?? undefined,
    errors,
  );
}

function makeUrl(path: string): string {
  if (!path.startsWith("/api/v1/")) {
    throw new Error("API path phải bắt đầu bằng /api/v1/.");
  }
  return `/api/gateway${path}`;
}

function requestHeaders(options: ApiRequestOptions): Headers {
  const headers = new Headers(options.headers);
  headers.set("Accept", headers.get("Accept") ?? "application/json");
  const accessToken = getStoredToken(SESSION_ACCESS_KEY);
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  if (
    options.body !== undefined &&
    options.body !== null &&
    typeof options.body === "object" &&
    !(options.body instanceof FormData) &&
    !(options.body instanceof Blob) &&
    !(options.body instanceof URLSearchParams) &&
    !(options.body instanceof ArrayBuffer)
  ) {
    headers.set("Content-Type", headers.get("Content-Type") ?? "application/json");
  }
  return headers;
}

function requestBody(options: ApiRequestOptions): BodyInit | null | undefined {
  const body = options.body;
  if (
    body !== undefined &&
    body !== null &&
    typeof body === "object" &&
    !(body instanceof FormData) &&
    !(body instanceof Blob) &&
    !(body instanceof URLSearchParams) &&
    !(body instanceof ArrayBuffer)
  ) {
    return JSON.stringify(body);
  }
  return body as BodyInit | null | undefined;
}

async function sendWithMetadata<T>(path: string, method: string, options: ApiRequestOptions): Promise<{ data: T; headers: Headers }> {
  const isMeGet = path === "/api/v1/me" && method === "GET" && !options.signal;
  const activeToken = isMeGet ? getStoredToken(SESSION_ACCESS_KEY) : null;
  if (isMeGet && meGetInFlight && meGetInFlight.token === activeToken) {
    return meGetInFlight.promise as Promise<{ data: T; headers: Headers }>;
  }

  const execute = async (): Promise<{ data: T; headers: Headers }> => {
    const requestOptions = { ...options } as RequestInit;
    delete (requestOptions as ApiRequestOptions).skipRefresh;
    const response = await fetch(makeUrl(path), {
      ...requestOptions,
      method,
      headers: requestHeaders(options),
      body: requestBody(options),
      cache: "no-store",
    });
    const payload = await readPayload(response);

    if (!response.ok) throw toError(response, payload);
    if (response.status === 204) return { data: undefined as T, headers: response.headers };
    if (isMeGet && activeToken && getStoredToken(SESSION_ACCESS_KEY) === activeToken) {
      const profile =
        payload && typeof payload === "object" && "data" in payload
          ? (payload as ApiResponse<Record<string, unknown>>).data
          : (payload as Record<string, unknown> | null);
      const status =
        typeof profile?.status === "string" ? profile.status.toUpperCase() : "";
      if (!["BANNED", "DELETED"].includes(status)) {
        let verifiedToken = activeToken;
        const jwtUser = extractUserFromToken(activeToken);
        const jwtRoles = jwtUser?.roles.map((role) => role.toLowerCase()) ?? [];
        if (
          !options.skipRefresh && profile && jwtUser &&
          rolesFromPayload(profile).some((role) => role.toLowerCase() === "seller") &&
          jwtRoles.includes("buyer") && !jwtRoles.includes("seller")
        ) {
          const rotate = () => getStoredToken(SESSION_ACCESS_KEY) === activeToken
            ? refreshAccessToken()
            : Promise.resolve(getStoredToken(SESSION_ACCESS_KEY));
          const rotated = navigator.locks
            ? await navigator.locks.request("nexus-seller-session-refresh", rotate)
            : await rotate();
          const promotedUser = extractUserFromToken(rotated);
          if (
            !rotated || promotedUser?.id !== jwtUser.id ||
            !promotedUser.roles.some((role) => role.toLowerCase() === "seller")
          ) {
            if (!getStoredToken(SESSION_ACCESS_KEY) && !hasRefreshToken()) invalidateSession();
            throw new ApiError("Chưa thể cập nhật quyền người bán. Vui lòng thử lại.", 503, null, "SESSION_ROLE_REFRESH_UNAVAILABLE");
          }
          if (getStoredToken(SESSION_ACCESS_KEY) === rotated) verifiedToken = rotated;
        }
        lastAccountVerified = { token: verifiedToken, verifiedAt: Date.now() };
        lastAccountCheckFailed = null;
      }
    }
    return { data: payload as T, headers: response.headers };
  };

  if (!isMeGet) {
    return execute();
  }

  const current = {
    token: activeToken,
    promise: execute().finally(() => {
      if (meGetInFlight === current) meGetInFlight = null;
    }),
  };
  meGetInFlight = current;
  return current.promise as Promise<{ data: T; headers: Headers }>;
}

async function send<T>(path: string, method: string, options: ApiRequestOptions): Promise<T> {
  return (await sendWithMetadata<T>(path, method, options)).data;
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredToken(SESSION_REFRESH_KEY);
  if (!refreshToken) return null;
  if (refreshInFlight?.token === refreshToken) return refreshInFlight.promise;

  const check = { token: refreshToken, promise: Promise.resolve<string | null>(null) };
  check.promise = (async () => {
    try {
      const response = await fetch(makeUrl("/api/v1/auth/refresh"), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken, deviceInfo: navigator.userAgent }),
        cache: "no-store",
      });
      const payload = await readPayload(response);
      if (!response.ok || typeof payload !== "object" || payload === null) {
        if ([400, 401, 403].includes(response.status) && getStoredToken(SESSION_REFRESH_KEY) === refreshToken) clearSessionTokens();
        return null;
      }
      const data = "data" in payload ? (payload as ApiResponse<Record<string, unknown>>).data : payload as Record<string, unknown>;
      const access = data?.accessToken;
      const refresh = data?.refreshToken;
      if (typeof access !== "string" || typeof refresh !== "string") {
        return null;
      }
      if (getStoredToken(SESSION_REFRESH_KEY) !== refreshToken) return null;

      saveSessionTokens(access, refresh);
      lastRefreshedAccessToken = access;

      return access;
    } catch {
      return null;
    } finally {
      if (refreshInFlight === check) refreshInFlight = null;
    }
  })();
  refreshInFlight = check;
  return check.promise;
}

async function ensureAccountActive(path: string, attemptedTokens: Set<string> = new Set()): Promise<void> {
  if (path === "/api/v1/me" || path.startsWith("/api/v1/auth/")) return;
  const accessToken = getStoredToken(SESSION_ACCESS_KEY);
  if (!accessToken) return;
  if (
    lastAccountVerified &&
    lastAccountVerified.token === accessToken &&
    Date.now() - lastAccountVerified.verifiedAt < ACCOUNT_CHECK_TTL_MS
  ) {
    return;
  }
  if (
    lastAccountCheckFailed &&
    lastAccountCheckFailed.token === accessToken &&
    Date.now() - lastAccountCheckFailed.failedAt < ACCOUNT_CHECK_TTL_MS
  ) {
    return;
  }
  if (attemptedTokens.has(accessToken) || attemptedTokens.size >= 2) {
    return;
  }
  attemptedTokens.add(accessToken);

  if (accountCheckInFlight?.token !== accessToken) {
    const check = { token: accessToken, promise: Promise.resolve() };
    check.promise = (async () => {
      try {
        const response = await request<ApiResponse<{ status?: string }> | { status?: string }>("/api/v1/me", "GET", {});
        if (getStoredToken(SESSION_ACCESS_KEY) !== accessToken) return;
        const profile = response && typeof response === "object" && "data" in response ? response.data : response;
        if (["BANNED", "DELETED"].includes(profile.status?.toUpperCase() ?? "")) {
          throw new ApiError("Tài khoản đã bị khóa hoặc xóa. Vui lòng đăng nhập lại.", 403, response, "ACCOUNT_BANNED");
        }
        lastAccountVerified = { token: accessToken, verifiedAt: Date.now() };
        lastAccountCheckFailed = null;
      } catch (error) {
        const afterToken = getStoredToken(SESSION_ACCESS_KEY);
        const tokenFromSelfRefresh = afterToken !== null && afterToken === lastRefreshedAccessToken;
        if (afterToken !== accessToken && !tokenFromSelfRefresh) return;
        if (error instanceof ApiError && (["ACCOUNT_BANNED", "USER_BANNED"].includes(error.errorCode ?? "") || (error.status === 401 && !hasRefreshToken()))) {
          invalidateSession();
          throw error;
        }
        if (afterToken) {
          lastAccountCheckFailed = { token: afterToken, failedAt: Date.now() };
        }
        // A transient profile failure must not block an unrelated request.
      }
    })().finally(() => { if (accountCheckInFlight === check) accountCheckInFlight = null; });
    accountCheckInFlight = check;
  }
  await accountCheckInFlight.promise;
  const currentToken = getStoredToken(SESSION_ACCESS_KEY);
  if (!currentToken) return;
  if (
    currentToken !== accessToken &&
    !attemptedTokens.has(currentToken) &&
    !(lastAccountCheckFailed && lastAccountCheckFailed.token === currentToken && Date.now() - lastAccountCheckFailed.failedAt < ACCOUNT_CHECK_TTL_MS) &&
    !(lastAccountVerified && lastAccountVerified.token === currentToken && Date.now() - lastAccountVerified.verifiedAt < ACCOUNT_CHECK_TTL_MS)
  ) {
    await ensureAccountActive(path, attemptedTokens);
  }
}

async function request<T>(path: string, method: string, options: ApiRequestOptions = {}): Promise<T> {
  await ensureAccountActive(path);
  try {
    return await send<T>(path, method, options);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || options.skipRefresh || path === "/api/v1/auth/refresh") {
      throw error;
    }
    const accessToken = await refreshAccessToken();
    if (!accessToken) throw error;
    return send<T>(path, method, options);
  }
}

async function requestWithMetadata<T>(path: string, method: string, options: ApiRequestOptions = {}): Promise<{ data: T; headers: Headers }> {
  await ensureAccountActive(path);
  try {
    return await sendWithMetadata<T>(path, method, options);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || options.skipRefresh || path === "/api/v1/auth/refresh") {
      throw error;
    }
    const accessToken = await refreshAccessToken();
    if (!accessToken) throw error;
    return sendWithMetadata<T>(path, method, options);
  }
}

/** Fetches a binary answer (such as a spreadsheet) with the signed-in token. One refresh is tried on 401. */
export async function fetchBlob(path: string, signal?: AbortSignal): Promise<{ blob: Blob; fileName: string | null }> {
  async function attempt(): Promise<Response> {
    const headers = requestHeaders({});
    headers.set("Accept", "*/*");
    return fetch(makeUrl(path), { method: "GET", headers, signal, cache: "no-store" });
  }
  let response = await attempt();
  if (response.status === 401 && (await refreshAccessToken())) response = await attempt();
  if (!response.ok) {
    let payload: unknown;
    try { payload = await response.json(); } catch { payload = undefined; }
    throw toError(response, payload);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return { blob: await response.blob(), fileName: match ? decodeURIComponent(match[1]) : null };
}

export const api = {
  request,
  get<T>(path: string, options?: ApiRequestOptions) {
    return request<T>(path, "GET", options ?? {});
  },
  getWithMetadata<T>(path: string, options?: ApiRequestOptions) {
    return requestWithMetadata<T>(path, "GET", options ?? {});
  },
  post<T>(path: string, body?: ApiRequestOptions["body"], options?: ApiRequestOptions) {
    return request<T>(path, "POST", { ...options, body });
  },
  put<T>(path: string, body?: ApiRequestOptions["body"], options?: ApiRequestOptions) {
    return request<T>(path, "PUT", { ...options, body });
  },
  patch<T>(path: string, body?: ApiRequestOptions["body"], options?: ApiRequestOptions) {
    return request<T>(path, "PATCH", { ...options, body });
  },
  delete<T>(path: string, options?: ApiRequestOptions) {
    return request<T>(path, "DELETE", options ?? {});
  },
};

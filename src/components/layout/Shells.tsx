"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, Suspense, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AccountMenu, type AccountMenuItem } from "./AccountMenu";
import type { NavigationItem, NavigationSection } from "@/constants/navigation";
import { buyerNavigationSections } from "@/constants/navigation";
import { ROUTES } from "@/constants/routes";
import { Icon } from "@/components/ui/Icon";
import { BackToTop } from "@/components/ui/BackToTop";
import { useSession } from "@/components/auth/SessionProvider";
import { useResolvedAvatar } from "@/lib/auth/avatar-storage";
import { authService } from "@/features/auth";
import { NotificationBell } from "@/features/notification";
import { NexusBrandHeader } from "@/components/ui/NexusLogo";
import { useEnabledNavigationSections } from "@/lib/features/use-enabled-navigation";
import { NavLinks } from "./NavLinks";
import { Breadcrumbs } from "./Breadcrumbs";
import { buyerPageWidth } from "@/lib/layout/buyer-page-width";
import "./buyer-frame.css";
import { useApiResource } from "@/lib/api/use-api-resource";
import { categoryGroups, loadCategories } from "@/features/catalog/categories";
import {
  CART_CHANGED_EVENT,
  ensureCartFetchedOnEntry,
  getCachedCartCount,
  resetCartBootstrap,
} from "@/features/commerce/services/commerce.service";
import {
  getNormalizedUserRoles,
  getPortalHomeRoute,
  getPrimaryPortalRole,
  isAdminOrStaffUser,
} from "@/lib/auth/role-routing";

const roleDashboardLinks = [
  { role: "seller", label: "Kênh người bán", href: ROUTES.seller.products, icon: "grid" },
] as const;

export type ActiveRoleInfo = {
  key: "admin" | "staff" | "seller" | "buyer";
  label: string;
  tone: "indigo" | "sky" | "amber" | "slate";
};

export function getNormalizedRoles(
  user: { roles?: string[]; role?: string | null } | null | undefined,
): string[] {
  return getNormalizedUserRoles(user);
}

export function resolveUserRole(
  user: { roles?: string[]; role?: string | null } | null | undefined,
  contextualRole?: string,
): ActiveRoleInfo | null {
  if (!user && !contextualRole) return null;

  const primary = getPrimaryPortalRole(user);
  const normalized = getNormalizedRoles(user);

  // Admin and Staff always stay locked to their strict system role regardless of context:
  if (primary === "admin") {
    return { key: "admin", label: "Quản trị viên", tone: "indigo" };
  }
  if (primary === "staff") {
    return { key: "staff", label: "Nhân viên", tone: "sky" };
  }

  // If in a Seller portal and the user possesses the Seller role, favor Seller:
  if (contextualRole) {
    const ctx = contextualRole.toLocaleLowerCase("en-US");
    if ((ctx.includes("bán") || ctx.includes("seller")) && normalized.includes("seller")) {
      return { key: "seller", label: "Người bán", tone: "amber" };
    }
  }

  if (primary === "seller") {
    return { key: "seller", label: "Người bán", tone: "amber" };
  }
  if (primary === "buyer") {
    return { key: "buyer", label: "Người mua", tone: "slate" };
  }

  // Fallback to contextual role string if user session is not yet loaded:
  if (contextualRole) {
    const ctx = contextualRole.toLocaleLowerCase("en-US");
    if (ctx.includes("quản trị") || ctx.includes("admin")) return { key: "admin", label: contextualRole, tone: "indigo" };
    if (ctx.includes("nhân viên") || ctx.includes("staff")) return { key: "staff", label: contextualRole, tone: "sky" };
    if (ctx.includes("bán") || ctx.includes("seller")) return { key: "seller", label: contextualRole, tone: "amber" };
    return { key: "buyer", label: contextualRole, tone: "slate" };
  }

  return null;
}

export function getRoleHomeRoute(
  user: { roles?: string[]; role?: string | null } | null | undefined,
  contextualRole?: string,
): string {
  return getPortalHomeRoute(user, contextualRole);
}

export function getRoleHomeLabel(
  user: { roles?: string[]; role?: string | null } | null | undefined,
  contextualRole?: string,
): string {
  const route = getRoleHomeRoute(user, contextualRole);
  if (route === ROUTES.admin.overview) return "Về trang quản trị";
  if (route === ROUTES.staff.auctions) return "Về trang vận hành";
  if (route === ROUTES.seller.products) return "Về kênh người bán";
  return "Quay lại trang chủ";
}

function dashboardsForRoles(user: { roles?: string[]; role?: string | null } | null | undefined) {
  // Admin and Staff have dedicated portals and never see Marketplace dashboard switchers.
  if (isAdminOrStaffUser(user)) return [];
  const normalized = getNormalizedRoles(user);
  return roleDashboardLinks.filter((entry) => normalized.includes(entry.role));
}

export function Brand({
  compact = false,
  light = false,
}: {
  compact?: boolean;
  light?: boolean;
}) {
  return <NexusBrandHeader compact={compact} light={light} height={26} />;
}

function AccountNavigation() {
  const { user, clearSession } = useSession();
  const avatarUrl = useResolvedAvatar(user);
  const router = useRouter();
  const displayName =
    user?.displayName ||
    user?.firstName ||
    user?.username ||
    user?.email ||
    "tài khoản";
  const normalizedRoles = getNormalizedRoles(user);
  const isSeller = normalizedRoles.includes("seller");
  const roleInfo = resolveUserRole(user);

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // Clear the local session even when the Gateway is unavailable.
    } finally {
      clearSession();
      router.replace(ROUTES.auth.login);
    }
  };

  const buyerItems: AccountMenuItem[] = user
    ? [
        isSeller
          ? { href: ROUTES.seller.shop, label: "Hồ sơ gian hàng & Kho", icon: "warehouse", dividerAfter: true }
          : { href: ROUTES.buyer.becomeSeller, label: "Đăng ký bán hàng", icon: "warehouse", dividerAfter: true },
        { href: ROUTES.buyer.wallet, label: "Ví của tôi", icon: "wallet" },
        { href: ROUTES.buyer.reports, label: "Báo cáo", icon: "flag" },
        { href: ROUTES.auth.profile, label: "Hồ sơ cá nhân", icon: "user" },
        { href: ROUTES.auth.addresses, label: "Sổ địa chỉ", icon: "warehouse" },
        { href: ROUTES.auth.sessions, label: "Phiên đăng nhập", icon: "shield" },
        { href: ROUTES.auth.notificationPreferences, label: "Tuỳ chọn thông báo", icon: "flag" },
        { href: ROUTES.auth.changePassword, label: "Đổi mật khẩu", icon: "shield" },
      ]
    : [];

  return (
    <div className="account-nav">
      {user ? (
        <AccountMenu
          placement="down"
          triggerVariant="avatar"
          displayName={displayName}
          avatarUrl={avatarUrl}
          subtitle={user.email ?? user.username ?? undefined}
          rolePill={roleInfo}
          items={buyerItems}
          onLogout={() => void logout()}
        />
      ) : (
        <div className="header-auth-actions">
          <Link className="header-action-pill account-login" href={ROUTES.auth.login}>
            Đăng nhập
          </Link>
          <Link className="header-action-pill header-action-pill-primary" href={ROUTES.auth.register}>
            Đăng ký
          </Link>
        </div>
      )}
    </div>
  );
}

function PortalAccountMenu({ role }: { role: string }) {
  const { user, clearSession } = useSession();
  const avatarUrl = useResolvedAvatar(user);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const isSeller = role === "Người bán";
  const roleInfo = resolveUserRole(user, role);
  const displayRole = roleInfo?.label ?? role;
  const normalizedRoles = getNormalizedRoles(user);
  const isAdminOrStaff =
    normalizedRoles.includes("admin") ||
    normalizedRoles.includes("administrator") ||
    normalizedRoles.includes("staff") ||
    normalizedRoles.includes("supportstaff") ||
    role.toLocaleLowerCase("en-US").includes("quản trị") ||
    role.toLocaleLowerCase("en-US").includes("nhân viên");
  const canAccessMarketplace = !isAdminOrStaff;
  const displayName =
    user?.displayName?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    user?.username?.trim() ||
    user?.email ||
    "Tài khoản Nexus";

  async function logout() {
    setBusy(true);
    try {
      await authService.logout();
    } catch {
      // Keep the local session closed if the Gateway is unavailable.
    }
    clearSession();
    router.replace(ROUTES.auth.login);
  }

  const portalItems: AccountMenuItem[] = [];
  if (canAccessMarketplace && isSeller) {
    portalItems.push(
      { href: ROUTES.home, label: "Về trang mua hàng", icon: "home", highlight: true },
      { href: ROUTES.buyer.orders, label: "Đơn mua", icon: "orders" },
      { href: ROUTES.buyer.cart, label: "Giỏ hàng", icon: "bag", dividerAfter: true },
    );
  }
  if (user) {
    portalItems.push(
      { href: ROUTES.auth.profile, label: "Hồ sơ cá nhân", icon: "user" },
      { href: ROUTES.auth.addresses, label: "Sổ địa chỉ", icon: "warehouse" },
      { href: ROUTES.auth.changePassword, label: "Đổi mật khẩu", icon: "shield" },
    );
  }

  return (
    <div className="portal-account-menu">
      <div className="portal-account-row">
        <AccountMenu
          placement="up"
          triggerVariant="sidebar"
          displayName={displayName}
          avatarUrl={avatarUrl}
          subtitle={displayRole}
          items={portalItems}
          onLogout={user ? () => void logout() : undefined}
          logoutBusy={busy}
          loginHref={!user ? ROUTES.auth.login : undefined}
        />
        {user && (
          <NotificationBell
            href={isSeller ? ROUTES.seller.notifications : undefined}
            portal
            showActions={isSeller}
          />
        )}
      </div>
    </div>
  );
}

function BuyerCategoryMenu() {
  const categories = useApiResource("/api/v1/categories", loadCategories);
  return (
    <nav aria-label="Danh mục sản phẩm" className="buyer-category-menu">
      <div className="buyer-nav-dropdown-head">
        <strong>Khám phá danh mục</strong>
        <Link className="buyer-nav-dropdown-all" href={ROUTES.catalog.index}>
          Tất cả sản phẩm <Icon name="arrow" size={14} />
        </Link>
      </div>
      {categories.error ? (
        <div className="buyer-category-menu-state" role="alert">
          Không tải được danh mục.{" "}
          <button type="button" onClick={categories.reload}>
            Thử lại
          </button>
        </div>
      ) : categories.loading ? (
        <p className="buyer-category-menu-state" role="status">
          Đang tải danh mục…
        </p>
      ) : categories.data?.length ? (
        <div className="buyer-category-menu-grid">
          {categoryGroups(categories.data).map(({ parent, children }) => (
            <div className="buyer-category-card" key={parent.id}>
              <Link
                className="buyer-category-card-main"
                href={`${ROUTES.catalog.index}?categoryId=${encodeURIComponent(parent.id)}`}
              >
                <span className="buyer-nav-dropdown-icon">
                  <Icon name="layers" size={17} />
                </span>
                <span className="buyer-nav-dropdown-copy">
                  <span className="buyer-nav-dropdown-label">{parent.name}</span>
                  {children.length === 0 && (
                    <span className="buyer-nav-dropdown-desc">Xem tất cả sản phẩm</span>
                  )}
                </span>
              </Link>
              {children.length > 0 && (
                <div className="buyer-category-chips">
                  {children.map((child) => (
                    <Link
                      key={child.id}
                      className="buyer-category-chip"
                      href={`${ROUTES.catalog.index}?categoryId=${encodeURIComponent(child.id)}`}
                    >
                      {child.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="buyer-category-menu-state">Chưa có danh mục.</p>
      )}
    </nav>
  );
}

function BuyerHeaderNav({ isSeller }: { isSeller: boolean }) {
  const enabledBuyerSections = useEnabledNavigationSections(buyerNavigationSections);
  const dynamicBuyerSections = enabledBuyerSections.filter(
    (section) => !(section.kind === "item" && section.item.href === ROUTES.buyer.becomeSeller && isSeller),
  );

  return (
    <div className="buyer-nav-wrap">
      <Suspense fallback={null}>
        <NavLinks
          sections={dynamicBuyerSections}
          variant="top"
          ariaLabel="Điều hướng mua sắm"
          catalogMenu={<BuyerCategoryMenu />}
        />
      </Suspense>
    </div>
  );
}

function HeaderCartLink() {
  const { user, ready } = useSession();
  const [cartCount, setCartCount] = useState<number | null>(() => getCachedCartCount());

  useEffect(() => {
    if (!ready) return;
    if (!user?.id) {
      resetCartBootstrap();
      return;
    }
    void ensureCartFetchedOnEntry(user.id);
  }, [ready, user?.id]);

  useEffect(() => {
    const onCartChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ count?: number | null }>).detail;
      if (detail && detail.count !== undefined) {
        setCartCount(detail.count);
      } else {
        setCartCount(getCachedCartCount());
      }
    };
    window.addEventListener(CART_CHANGED_EVENT, onCartChanged);
    return () => window.removeEventListener(CART_CHANGED_EVENT, onCartChanged);
  }, []);

  const displayCount = user?.id ? cartCount : null;

  return (
    <Link href={ROUTES.buyer.cart} className="header-action-pill header-cart-link">
      <Icon name="bag" size={16} />
      <span>Giỏ hàng</span>
      {displayCount !== null && displayCount > 0 && (
        <span className="header-cart-count" aria-label={`${displayCount} sản phẩm trong giỏ`}>
          {displayCount}
        </span>
      )}
    </Link>
  );
}

const SiteFooter = memo(function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <Brand compact />
        <p>Copyright 2026</p>
      </div>
      <p>© NEXUS</p>
    </footer>
  );
});

function HeaderSearchInner({
  initialKeyword,
  isCatalogPage,
  currentQuery,
}: {
  initialKeyword: string;
  isCatalogPage: boolean;
  currentQuery: string;
}) {
  const router = useRouter();
  const [keyword, setKeyword] = useState(initialKeyword);
  const trimmed = keyword.trim();

  function buildCatalogUrl(nextKeyword: string): string {
    if (isCatalogPage) {
      const next = new URLSearchParams(currentQuery);
      next.delete("page");
      if (nextKeyword) {
        next.set("keyword", nextKeyword);
      } else {
        next.delete("keyword");
      }
      const qs = next.toString();
      return qs ? `${ROUTES.catalog.index}?${qs}` : ROUTES.catalog.index;
    }
    return nextKeyword
      ? `${ROUTES.catalog.index}?keyword=${encodeURIComponent(nextKeyword)}`
      : ROUTES.catalog.index;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(buildCatalogUrl(trimmed));
  }

  return (
    <form
      action={ROUTES.catalog.index}
      method="get"
      className={`header-search${trimmed ? " has-value" : ""}`}
      onSubmit={handleSubmit}
    >
      <Icon name="search" size={18} />
      <label className="sr-only" htmlFor="site-search">
        Tìm sản phẩm, gian hàng
      </label>
      <input
        id="site-search"
        type="search"
        name="keyword"
        maxLength={100}
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        placeholder="Tìm sản phẩm, gian hàng…"
      />
      {keyword && (
        <button
          type="button"
          className="header-search-clear"
          aria-label="Xóa từ khóa tìm kiếm"
          onClick={() => {
            setKeyword("");
            if (isCatalogPage && initialKeyword) {
              router.push(buildCatalogUrl(""), { scroll: false });
            }
          }}
        >
          <Icon name="xCircle" size={15} />
        </button>
      )}
      <button type="submit" className="header-search-submit" aria-label="Tìm kiếm">
        <Icon name="arrow" size={17} />
      </button>
    </form>
  );
}

function HeaderSearchBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isCatalogPage = pathname === ROUTES.catalog.index;
  const urlKeyword = isCatalogPage ? (searchParams.get("keyword") ?? "") : "";
  return (
    <HeaderSearchInner
      key={`${pathname}:${urlKeyword}`}
      initialKeyword={urlKeyword}
      isCatalogPage={isCatalogPage}
      currentQuery={searchParams.toString()}
    />
  );
}

export function BuyerShell({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const restrictedToPortal = ready && isAdminOrStaffUser(user);
  const portalRedirectHref = restrictedToPortal ? getRoleHomeRoute(user) : null;

  useEffect(() => {
    if (portalRedirectHref) {
      router.replace(portalRedirectHref);
    }
  }, [portalRedirectHref, router]);

  if (restrictedToPortal) {
    return (
      <main className="route-loading" role="status" aria-live="polite">
        Đang chuyển hướng về phân hệ chuyên biệt…
      </main>
    );
  }

  const dashboardLinks = dashboardsForRoles(user);
  const hasPrivilegedRole = dashboardLinks.length > 0;
  const isSeller = getNormalizedRoles(user).includes("seller");

  return (
    <div className="site-shell buyer-glass-shell">
      <header className="buyer-header">
        <div className="buyer-header-inner">
          <Link href={ROUTES.home} aria-label="Nexus · Trang chủ" title="Trang chủ">
            <Brand />
          </Link>
          <Suspense
            fallback={
              <form action={ROUTES.catalog.index} method="get" className="header-search">
                <Icon name="search" size={18} />
                <label className="sr-only" htmlFor="site-search">
                  Tìm sản phẩm, gian hàng
                </label>
                <input
                  id="site-search"
                  type="search"
                  name="keyword"
                  placeholder="Tìm sản phẩm, gian hàng…"
                />
                <button type="submit" className="header-search-submit" aria-label="Tìm kiếm">
                  <Icon name="arrow" size={17} />
                </button>
              </form>
            }
          >
            <HeaderSearchBar />
          </Suspense>
          <div className="header-actions">
            {hasPrivilegedRole &&
              dashboardLinks.map(({ role, label, href, icon }) => (
                <Link
                  key={role}
                  className="header-action-pill"
                  href={href}
                  aria-label={label}
                  title={label}
                >
                  <Icon name={icon} size={16} />
                  <span>{label}</span>
                </Link>
              ))}
            <Link href={ROUTES.buyer.orders} className="header-action-pill" aria-label="Đơn mua" title="Đơn mua">
              <Icon name="orders" size={16} />
              <span>Đơn mua</span>
            </Link>
            <HeaderCartLink />
            <NotificationBell href={ROUTES.buyer.notifications} />
            <AccountNavigation />
          </div>
        </div>
        <BuyerHeaderNav isSeller={isSeller} />
      </header>
      <main id="main-content" className="buyer-main" data-width={buyerPageWidth(pathname)}>
        <Suspense fallback={null}>
          <Breadcrumbs />
        </Suspense>
        {children}
      </main>
      <SiteFooter />
      <BackToTop />
    </div>
  );
}

export function PortalShell({
  children,
  role,
  subtitle,
  items = [],
  sections,
}: {
  children: ReactNode;
  role: string;
  subtitle: string;
  items?: NavigationItem[];
  sections?: NavigationSection[];
}) {
  const { user } = useSession();
  const roleInfo = resolveUserRole(user, role);
  const displayRole = roleInfo?.label ?? role;
  const portalHomeHref = getRoleHomeRoute(user, role);
  const portalHomeLabel = getRoleHomeLabel(user, role);

  return (
    <div className={`portal-shell${role === "Người bán" || role === "Nhân viên" || role === "Quản trị viên" ? " portal-shell-operations" : ""}`}>
      <aside className="portal-sidebar">
        <div className="sidebar-brand">
          <Link
            href={portalHomeHref}
            aria-label={`NEXUS - ${portalHomeLabel}`}
            title={portalHomeLabel}
            style={{ display: "inline-flex", textDecoration: "none" }}
          >
            <Brand />
          </Link>
        </div>
        <p className="sidebar-label">{subtitle}</p>
        <Suspense fallback={null}>
          <NavLinks items={items} sections={sections} />
        </Suspense>
        <PortalAccountMenu role={role} />
      </aside>
      <div className="portal-column">
        <details className="mobile-menu">
          <summary>
            <Brand compact />
            <span>Menu {displayRole}</span>
            <Icon name="chevronDown" size={16} />
          </summary>
          <div className="mobile-menu-panel">
            <Suspense fallback={null}>
              <NavLinks items={items} sections={sections} />
            </Suspense>
            <PortalAccountMenu role={role} />
          </div>
        </details>
        <main id="main-content" className="portal-main">
          <Suspense fallback={null}>
            <Breadcrumbs portal />
          </Suspense>
          {children}
        </main>
      </div>
      <BackToTop />
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useSession();

  const isFullScreenAuth =
    pathname === ROUTES.auth.login ||
    pathname === ROUTES.auth.register ||
    Boolean(pathname?.startsWith(ROUTES.auth.forgotPassword)) ||
    Boolean(pathname?.startsWith(ROUTES.auth.resetPassword));

  if (isFullScreenAuth) {
    return <>{children}</>;
  }

  const homeHref = getRoleHomeRoute(user);
  const homeLabel = getRoleHomeLabel(user);

  return (
    <div className="auth-shell">
      <header className="auth-header">
        <Link href={homeHref} aria-label={`NEXUS - ${homeLabel}`} title={homeLabel}>
          <Brand />
        </Link>
        <Link className="auth-home" href={homeHref}>
          {homeLabel}
        </Link>
      </header>
      <main className="auth-main">{children}</main>
      <footer className="auth-footer">
        <span>© NEXUS</span>
        <span>Điều khoản dịch vụ　·　Chính sách bảo mật</span>
      </footer>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { NavigationItem, NavigationSection } from "@/constants/navigation";
import { ROUTES } from "@/constants/routes";
import { Icon } from "@/components/ui/Icon";

function isHrefMatch(pathname: string, href: string): boolean {
  if (href === ROUTES.seller.auctionProducts && (pathname === ROUTES.seller.newAuctionProduct || pathname.startsWith("/seller/products/auction/"))) {
    return true;
  }
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function findBestMatchHref(pathname: string, items: readonly NavigationItem[]): string | null {
  if (pathname === ROUTES.seller.newAuctionProduct || pathname.startsWith("/seller/products/auction/")) {
    const auctionProductsItem = items.find((item) => item.href === ROUTES.seller.auctionProducts);
    if (auctionProductsItem) return auctionProductsItem.href;
  }
  let best: string | null = null;
  for (const item of items) {
    if (isHrefMatch(pathname, item.href)) {
      if (!best || item.href.length > best.length) {
        best = item.href;
      }
    }
  }
  return best;
}

export function NavLinks({
  items = [],
  sections,
  variant = "side",
  ariaLabel = "Điều hướng",
  catalogMenu,
}: {
  items?: NavigationItem[];
  sections?: NavigationSection[];
  variant?: "side" | "top";
  ariaLabel?: string;
  catalogMenu?: ReactNode;
}) {
  const pathname = usePathname();
  const navInstanceId = useId();
  const [openDropdownState, setOpenDropdownState] = useState<{ path: string; id: string } | null>(null);
  const openDropdown = openDropdownState?.path === pathname ? openDropdownState.id : null;
  const [pending, setPending] = useState<{ fromPath: string; href: string } | null>(null);
  const optimisticHref = variant === "top" && pending?.fromPath === pathname ? pending.href : null;
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const initializedRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(
    (id: string) => {
      clearCloseTimer();
      setOpenDropdownState({ path: pathname, id });
    },
    [clearCloseTimer, pathname],
  );

  const scheduleClose = useCallback(
    (id: string) => {
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        setOpenDropdownState((current) =>
          current && current.path === pathname && current.id === id ? null : current,
        );
        closeTimerRef.current = null;
      }, 160);
    },
    [clearCloseTimer, pathname],
  );

  const closeImmediately = useCallback(() => {
    clearCloseTimer();
    setOpenDropdownState(null);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    if (variant !== "top" || !openDropdown) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        closeImmediately();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeImmediately();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [variant, openDropdown, closeImmediately]);

  const flatItems = useMemo(() => {
    if (!sections) return items;
    return sections.flatMap((section) => (section.kind === "item" ? [section.item] : section.group.items));
  }, [items, sections]);

  const bestMatchHref = useMemo(() => findBestMatchHref(pathname, flatItems), [pathname, flatItems]);

  const activeGroupId = useMemo(() => {
    if (!sections || !bestMatchHref) return null;
    for (const section of sections) {
      if (section.kind === "group" && section.group.items.some((item) => item.href === bestMatchHref)) {
        return section.group.id;
      }
    }
    return null;
  }, [sections, bestMatchHref]);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), pending.fromPath === pathname ? 5000 : 0);
    return () => window.clearTimeout(timer);
  }, [pathname, pending]);

  const moveIndicator = (link: HTMLElement, animate: boolean) => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator) return;
    const target = link.closest<HTMLElement>(".buyer-nav-catalog, .buyer-nav-group") ?? link;
    const navBounds = nav.getBoundingClientRect();
    const bounds = target.getBoundingClientRect();
    indicator.style.transitionDuration = animate ? "" : "0ms";
    indicator.style.left = `${bounds.left - navBounds.left + nav.scrollLeft}px`;
    indicator.style.top = `${bounds.top - navBounds.top}px`;
    indicator.style.width = `${bounds.width}px`;
    indicator.style.height = `${bounds.height}px`;
    indicator.dataset.visible = "true";
  };

  useLayoutEffect(() => {
    if (variant !== "top") return;
    const activeLink = navRef.current?.querySelector<HTMLElement>(".nav-link.active");
    if (!activeLink) {
      if (indicatorRef.current) indicatorRef.current.dataset.visible = "false";
      return;
    }
    moveIndicator(activeLink, initializedRef.current);
    initializedRef.current = true;
  }, [pathname, variant, items, sections, optimisticHref]);

  useEffect(() => {
    if (variant !== "top" || !navRef.current) return;
    const nav = navRef.current;
    const observer = new ResizeObserver(() => {
      const activeLink = nav.querySelector<HTMLElement>(".nav-link.active");
      if (activeLink) {
        moveIndicator(activeLink, false);
      } else if (indicatorRef.current) {
        indicatorRef.current.dataset.visible = "false";
      }
    });
    observer.observe(nav);
    nav.querySelectorAll<HTMLElement>(".nav-link").forEach((link) => observer.observe(link.closest<HTMLElement>(".buyer-nav-catalog, .buyer-nav-group") ?? link));
    return () => observer.disconnect();
  }, [items, sections, variant]);

  const renderFlatItem = (item: NavigationItem, extraClassName?: string) => {
    const current = bestMatchHref === item.href;
    const active = optimisticHref ? item.href === optimisticHref : current;
    const className = [active ? "nav-link active" : "nav-link", extraClassName].filter(Boolean).join(" ");
    const link = (
      <Link
        className={className}
        href={item.href}
        aria-current={current ? "page" : undefined}
        onClick={(event) => {
          if (variant !== "top" || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
          if (!current) setPending({ fromPath: pathname, href: item.href });
          moveIndicator(event.currentTarget, true);
        }}
      >
        <Icon name={item.icon} size={extraClassName === "side-nav-sublink" || extraClassName === "side-nav-top-item" ? 16 : 18} />
        <span>{item.label}</span>
      </Link>
    );

    if (variant === "top" && catalogMenu && item.href === ROUTES.catalog.index) {
      const catalogOpen = openDropdown === "catalog";
      return (
        <div
          key={`${item.href}|${item.label}`}
          className="buyer-nav-catalog"
          data-open={catalogOpen}
          onMouseEnter={() => openMenu("catalog")}
          onMouseLeave={() => scheduleClose("catalog")}
          onFocusCapture={() => openMenu("catalog")}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) scheduleClose("catalog");
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeImmediately();
          }}
        >
          <Link
            className={active ? "nav-link active buyer-nav-group-trigger" : "nav-link buyer-nav-group-trigger"}
            href={item.href}
            aria-current={current ? "page" : undefined}
            aria-expanded={catalogOpen}
            aria-controls="buyer-catalog-menu"
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
              if (!catalogOpen) {
                event.preventDefault();
                openMenu("catalog");
                return;
              }
              closeImmediately();
              if (!current) setPending({ fromPath: pathname, href: item.href });
              moveIndicator(event.currentTarget, true);
            }}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            <Icon name="chevronDown" size={14} className="buyer-nav-group-chevron" />
          </Link>
          <div
            id="buyer-catalog-menu"
            className="buyer-nav-panel"
            data-open={catalogOpen}
            onMouseEnter={() => openMenu("catalog")}
            onClickCapture={(event) => {
              if ((event.target as HTMLElement).closest("a")) closeImmediately();
            }}
          >
            {catalogMenu}
          </div>
        </div>
      );
    }

    return (
      <span key={`${item.href}|${item.label}`} className="buyer-nav-item">
        {link}
      </span>
    );
  };

  if (variant === "side" && sections) {
    return (
      <nav ref={navRef} aria-label={ariaLabel} className="side-nav">
        {sections.map((section) => {
          if (section.kind === "item") {
            return renderFlatItem(section.item, "side-nav-top-item");
          }

          const { group } = section;
          const isOpen = openGroups[group.id] ?? (group.id === activeGroupId);
          const hasActiveChild = group.items.some((item) => item.href === bestMatchHref);
          const toggleClass = [
            "side-nav-group-toggle",
            hasActiveChild ? "has-active" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <div
              key={group.id}
              className="side-nav-group"
              data-open={isOpen ? "true" : "false"}
              data-active={hasActiveChild ? "true" : "false"}
            >
              <button
                type="button"
                className={toggleClass}
                aria-expanded={isOpen}
                aria-controls={`${navInstanceId}-group-${group.id}`}
                onClick={() =>
                  setOpenGroups((prev) => ({
                    ...prev,
                    [group.id]: !(prev[group.id] ?? (group.id === activeGroupId)),
                  }))
                }
              >
                <Icon name="chevron" size={14} className="side-nav-group-chevron" />
                <Icon name={group.icon} size={16} />
                <span className="side-nav-group-label">{group.label}</span>
              </button>
              <div
                id={`${navInstanceId}-group-${group.id}`}
                className="side-nav-group-items"
                hidden={!isOpen}
              >
                {group.items.map((item) => renderFlatItem(item, "side-nav-sublink"))}
              </div>
            </div>
          );
        })}
      </nav>
    );
  }

  if (variant === "top" && sections) {
    return (
      <nav ref={navRef} aria-label={ariaLabel} className="top-nav fluid-nav">
        <span ref={indicatorRef} className="fluid-nav-indicator" aria-hidden="true" />
        {sections.map((section) => {
          if (section.kind === "item") {
            return renderFlatItem(section.item);
          }

          const { group } = section;
          const isOpen = openDropdown === group.id;
          const hasActiveChild = group.items.some((item) =>
            optimisticHref ? item.href === optimisticHref : item.href === bestMatchHref,
          );
          const defaultHref = group.href ?? group.items[0]?.href ?? ROUTES.home;
          const defaultCurrent = bestMatchHref === defaultHref;
          const dropdownId = `${navInstanceId}-top-group-${group.id}`;

          return (
            <div
              key={group.id}
              className="buyer-nav-group"
              data-open={isOpen}
              onMouseEnter={() => openMenu(group.id)}
              onMouseLeave={() => scheduleClose(group.id)}
              onFocusCapture={() => openMenu(group.id)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) scheduleClose(group.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") closeImmediately();
              }}
            >
              <Link
                href={defaultHref}
                className={hasActiveChild ? "nav-link active buyer-nav-group-trigger" : "nav-link buyer-nav-group-trigger"}
                aria-current={defaultCurrent ? "page" : undefined}
                aria-expanded={isOpen}
                aria-controls={dropdownId}
                onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
                  if (!isOpen) {
                    event.preventDefault();
                    openMenu(group.id);
                    return;
                  }
                  closeImmediately();
                  if (!defaultCurrent) setPending({ fromPath: pathname, href: defaultHref });
                  moveIndicator(event.currentTarget, true);
                }}
              >
                <Icon name={group.icon} size={18} />
                <span>{group.label}</span>
                <Icon name="chevronDown" size={14} className="buyer-nav-group-chevron" />
              </Link>
              <div
                id={dropdownId}
                className="buyer-nav-dropdown"
                data-open={isOpen}
                onMouseEnter={() => openMenu(group.id)}
              >
                <div className="buyer-nav-dropdown-head">
                  <strong>{group.label}</strong>
                  <Link
                    className="buyer-nav-dropdown-all"
                    href={defaultHref}
                    onClick={() => {
                      closeImmediately();
                      if (!defaultCurrent) setPending({ fromPath: pathname, href: defaultHref });
                    }}
                  >
                    Xem tất cả <Icon name="arrow" size={14} />
                  </Link>
                </div>
                <div className="buyer-nav-dropdown-grid">
                  {group.items.map((subItem) => {
                    const subCurrent = bestMatchHref === subItem.href;
                    const subActive = optimisticHref ? subItem.href === optimisticHref : subCurrent;
                    return (
                      <Link
                        key={`${subItem.href}|${subItem.label}`}
                        href={subItem.href}
                        className={subActive ? "buyer-nav-dropdown-item active" : "buyer-nav-dropdown-item"}
                        aria-current={subCurrent ? "page" : undefined}
                        onClick={(event) => {
                          closeImmediately();
                          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
                          if (!subCurrent) setPending({ fromPath: pathname, href: subItem.href });
                          const groupEl = event.currentTarget.closest<HTMLElement>(".buyer-nav-group");
                          const triggerEl = groupEl?.querySelector<HTMLElement>(".buyer-nav-group-trigger");
                          if (triggerEl) moveIndicator(triggerEl, true);
                        }}
                      >
                        <span className="buyer-nav-dropdown-icon">
                          <Icon name={subItem.icon} size={17} />
                        </span>
                        <span className="buyer-nav-dropdown-copy">
                          <span className="buyer-nav-dropdown-label">{subItem.label}</span>
                          {subItem.description && (
                            <span className="buyer-nav-dropdown-desc">{subItem.description}</span>
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <nav ref={navRef} aria-label={ariaLabel} className={variant === "side" ? "side-nav" : "top-nav fluid-nav"}>
      {variant === "top" && <span ref={indicatorRef} className="fluid-nav-indicator" aria-hidden="true" />}
      {items.map((item) => renderFlatItem(item))}
    </nav>
  );
}

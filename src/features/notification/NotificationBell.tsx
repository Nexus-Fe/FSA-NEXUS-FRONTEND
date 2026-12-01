/* Lucian UX/UI Prompt #074 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#074 */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { useToast } from "@/components/ui/Toast";
import { useApiResource } from "@/lib/api/use-api-resource";
import { NotificationAction } from "./NotificationAction";
import { notificationService, notificationsChangedEvent, notifyNotificationsChanged } from "./services/notification.service";
import { describeError, formatError } from "@/lib/errors/error-messages";
import "./NotificationBell.css";

const POLL_INTERVAL_MS = 30_000;

export function NotificationBell({
  href,
  portal = false,
  showActions = true,
}: {
  href?: string;
  portal?: boolean;
  showActions?: boolean;
}) {
  // The seller portal links to the seller's pages; every other bell is the buyer's.
  const viewer = href?.startsWith("/seller") ? "seller" : "buyer";
  const { user } = useSession();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState("");
  const [ringing, setRinging] = useState(false);
  const [badgePop, setBadgePop] = useState(false);
  const [optimisticReadIds, setOptimisticReadIds] = useState<string[]>([]);
  const [optimisticAllRead, setOptimisticAllRead] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const prevCountRef = useRef<number | null>(null);
  const lastToastedIdRef = useRef<string | null>(null);

  const latest = useApiResource(user?.id ? `notifications:bell:${user.id}:${tab}` : null,
    (signal) => notificationService.getNotifications(1, 5, tab === "unread" ? false : undefined, signal));
  const unread = useApiResource(user?.id ? `notifications:unread:${user.id}` : null,
    (signal) => notificationService.getUnreadCount(signal));

  const rawItems = latest.data?.items ?? [];
  const optimisticReadSet = new Set(optimisticReadIds);
  const allItems = rawItems.map((item) =>
    optimisticAllRead || optimisticReadSet.has(item.id) ? { ...item, isRead: true } : item,
  );
  const optimisticDelta = rawItems.filter((item) => !item.isRead && optimisticReadSet.has(item.id)).length;
  const serverCount = unread.data ?? 0;
  const count = optimisticAllRead ? 0 : Math.max(0, serverCount - optimisticDelta);
  const hasResourceData = latest.data !== null && unread.data !== null;
  const reloadLatest = latest.reload;
  const reloadUnread = unread.reload;
  const reloadNotifications = useCallback(() => {
    reloadLatest();
    reloadUnread();
  }, [reloadLatest, reloadUnread]);

  useEffect(() => {
    // A tab change briefly has no data; do not treat its temporary zero as a new unread count.
    if (!hasResourceData) return;
    if (prevCountRef.current !== null && count > prevCountRef.current) {
      setRinging(true);
      setBadgePop(true);
      const newestUnread = latest.data?.items.find((item) => !item.isRead);
      if (newestUnread && newestUnread.id !== lastToastedIdRef.current) {
        lastToastedIdRef.current = newestUnread.id;
        showToast(newestUnread.title || "Bạn có thông báo mới.", "info");
      }
    }
    prevCountRef.current = count;
  }, [count, hasResourceData, latest.data?.items, showToast]);

  useEffect(() => {
    if (!user?.id) return;
    const onChanged = () => reloadNotifications();
    const onFocus = () => {
      if (document.visibilityState === "visible") reloadNotifications();
    };
    window.addEventListener(notificationsChangedEvent, onChanged);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") reloadNotifications();
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener(notificationsChangedEvent, onChanged);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.clearInterval(interval);
    };
  }, [user?.id, reloadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  if (!user) return null;

  async function markRead(id: string) {
    const prevReadIds = optimisticReadIds;
    if (!optimisticReadIds.includes(id)) {
      setOptimisticReadIds((current) => [...current, id]);
    }
    setBusyId(id);
    try {
      await notificationService.markAsRead(id);
      setActionError("");
      reloadNotifications();
      notifyNotificationsChanged();
    } catch (error) {
      setOptimisticReadIds(prevReadIds);
      const message = formatError(describeError(error, { operation: "write" }));
      setActionError(message);
      showToast(message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if ((count <= 0 && !allItems.some((item) => !item.isRead)) || markingAll) return;
    const prevAllRead = optimisticAllRead;
    setOptimisticAllRead(true);
    setMarkingAll(true);
    setActionError("");
    try {
      await notificationService.markAllAsRead();
      reloadNotifications();
      notifyNotificationsChanged();
    } catch (error) {
      setOptimisticAllRead(prevAllRead);
      const message = error instanceof Error ? error.message : "Không thể đánh dấu tất cả đã đọc.";
      setActionError(message);
      showToast(message, "error");
    } finally {
      setMarkingAll(false);
    }
  }

  const visibleItems = tab === "unread" ? allItems.filter((item) => !item.isRead) : allItems;
  const unreadInList = allItems.some((item) => !item.isRead);

  return (
    <div
      ref={rootRef}
      className={`u074${open ? "" : " is-closed"}${portal ? " notification-bell-portal" : ""}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          bellRef.current?.focus({ preventScroll: true });
        }
      }}
    >
      <button
        ref={bellRef}
        type="button"
        className={`u074-bell${ringing ? " ring" : ""}`}
        aria-expanded={open}
        aria-label={count ? `Thông báo, ${count} chưa đọc` : "Thông báo"}
        onAnimationEnd={() => setRinging(false)}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) reloadNotifications();
        }}
      >
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" />
        </svg>
        <span
          className={`u074-badge${count <= 0 ? " zero" : ""}${badgePop ? " is-pop" : ""}`}
          aria-hidden="true"
          onAnimationEnd={() => setBadgePop(false)}
        >
          {count > 99 ? "99+" : count}
        </span>
      </button>

      <div className="u074-pan" role="region" aria-label="Danh sách thông báo" aria-hidden={!open}>
        <div className="u074-ph" role="tablist" aria-label="Lọc thông báo">
          <button
            type="button"
            className="u074-tab"
            role="tab"
            tabIndex={open ? 0 : -1}
            aria-selected={tab === "all"}
            onClick={() => setTab("all")}
          >
            Tất cả
          </button>
          <button
            type="button"
            className="u074-tab"
            role="tab"
            tabIndex={open ? 0 : -1}
            aria-selected={tab === "unread"}
            onClick={() => setTab("unread")}
          >
            Chưa đọc
          </button>
          <button
            type="button"
            className="u074-all"
            tabIndex={open ? 0 : -1}
            disabled={(count <= 0 && !unreadInList) || markingAll}
            onClick={() => void markAllRead()}
          >
            {markingAll ? "Đang xử lý…" : "Đánh dấu tất cả"}
          </button>
        </div>

        {(latest.error || unread.error) && (
          <p className="u074-state" role="alert">
            Không tải được thông báo.{" "}
            <button type="button" className="u074-mark" onClick={reloadNotifications}>Thử lại</button>
          </p>
        )}
        {actionError && <p className="u074-state" role="alert">{actionError}</p>}
        {latest.loading && !latest.data && <p className="u074-state" role="status">Đang tải thông báo…</p>}
        {!latest.loading && !latest.error && !visibleItems.length && (
          <p className="u074-state">{tab === "unread" ? "Không có thông báo chưa đọc." : "Chưa có thông báo."}</p>
        )}

        {!!visibleItems.length && (
          <ul className="u074-list" aria-live="polite">
            {visibleItems.map((item) => (
              <li key={item.id} className="u074-it">
                <div className={`u074-row${item.isRead ? " read" : ""}`}>
                  <div className="u074-tx">
                    <strong>{item.title || "Thông báo Nexus"}</strong>
                    <p>{item.body || "Bạn có thông báo mới."}</p>
                  </div>
                  <div className="u074-meta">
                    {showActions && <NotificationAction item={item} viewer={viewer} onRead={reloadNotifications} />}
                    {!item.isRead && (
                      <button
                        type="button"
                        className="u074-mark"
                        tabIndex={open ? 0 : -1}
                        disabled={busyId === item.id || markingAll}
                        onClick={() => void markRead(item.id)}
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                  <span className="u074-dot" aria-hidden="true" />
                </div>
              </li>
            ))}
          </ul>
        )}

        {href && (
          <div className="u074-foot">
            <Link href={href} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
              Xem tất cả
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

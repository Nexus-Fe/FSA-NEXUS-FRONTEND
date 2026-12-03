"use client";

import { Notice } from "@/components/ui/Notice";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { AdminPagination, Card, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeVN } from "@/lib/date-time";
import { usePathname } from "next/navigation";
import { NotificationAction } from "./NotificationAction";
import { notificationService, notificationsChangedEvent, notifyNotificationsChanged } from "./services/notification.service";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { EmptyState } from "@/components/ui/EmptyState";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import "./NotificationsScreen.css";

const READ_FILTERS = [{ value: "all", label: "Tất cả" }, { value: "unread", label: "Chưa đọc" }] as const;

export function NotificationsScreen() {
  const { user } = useSession();
  const viewer = usePathname()?.startsWith("/seller") ? "seller" : "buyer";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState("");
  const resource = useApiResource(user?.id ? `notifications:${user.id}:${page}:${pageSize}:${unreadOnly}` : null,
    (signal) => notificationService.getNotifications(page, pageSize, unreadOnly ? false : undefined, signal), { keepPreviousData: true });
  const reloadNotifications = resource.reload;

  useEffect(() => {
    const onChanged = () => reloadNotifications();
    window.addEventListener(notificationsChangedEvent, onChanged);
    return () => window.removeEventListener(notificationsChangedEvent, onChanged);
  }, [reloadNotifications]);

  async function markRead(id: string) {
    setBusyId(id);
    setActionError("");
    try {
      await notificationService.markAsRead(id);
      resource.reload();
      notifyNotificationsChanged();
    } catch (error) {
      setActionError(formatError(describeError(error, { operation: "write" })));
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (markingAll) return;
    setMarkingAll(true);
    setActionError("");
    try {
      await notificationService.markAllAsRead();
      resource.reload();
      notifyNotificationsChanged();
    } catch (error) {
      setActionError(formatError(describeError(error, { operation: "write" })));
    } finally {
      setMarkingAll(false);
    }
  }

  const hasUnread = resource.data?.items.some((item) => !item.isRead) ?? false;

  const showFilter = (value: string) => { setUnreadOnly(value === "unread"); setPage(1); };

  return <>
    <PageHeading title="Thông báo" description="Cập nhật về tài khoản, gian hàng và đơn hàng của bạn." />
    <div className="notification-toolbar">
      {viewer === "buyer" ? <FluidChoiceBar mode="filter" ariaLabel="Hiển thị" options={READ_FILTERS} value={unreadOnly ? "unread" : "all"} onChange={showFilter} /> : <>
        <label htmlFor="notification-filter">Hiển thị</label>
        <select id="notification-filter" className="select-field" value={unreadOnly ? "unread" : "all"}
          onChange={(event) => showFilter(event.target.value)}>
          {READ_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </>}
      {hasUnread && (
        <button
          type="button"
          className="button button-secondary button-small"
          disabled={markingAll}
          onClick={() => void markAllRead()}
        >
          {markingAll ? "Đang cập nhật…" : "Đánh dấu tất cả đã đọc"}
        </button>
      )}
    </div>
    {actionError && <Notice tone="danger" role="alert">{actionError}</Notice>}
    {resource.error && <ErrorState cause={resource.error} onRetry={resource.reload} />}
    <Card className="card-pad">
      {resource.data?.items.length ? <ul className="notification-list data-state-region" data-refreshing={resource.refreshing ? "true" : undefined}>
        {resource.data.items.map((item) => <li key={item.id} className={item.isRead ? "" : "notification-unread"}>
          <div className="notification-list-heading">
            <strong><TruncatedText text={item.title || "Thông báo Nexus"} label="Tiêu đề thông báo" block /></strong>
            <time dateTime={item.createdAt}>{formatDateTimeVN(item.createdAt)}</time>
          </div>
          <p>{item.body || "Bạn có thông báo mới."}</p>
          <NotificationAction item={item} viewer={viewer} onRead={resource.reload} />
          {!item.isRead && <button type="button" className="button button-secondary button-small"
            disabled={busyId === item.id} onClick={() => void markRead(item.id)}>
            {busyId === item.id ? "Đang cập nhật…" : "Đánh dấu đã đọc"}
          </button>}
        </li>)}
      </ul> : resource.loading ? <LoadingState rows={4} label="Đang tải thông báo…" /> : resource.error ? null : <EmptyState title="Chưa có thông báo" description="Thông báo về đơn hàng, đấu giá và ví sẽ hiện ở đây." />}
    </Card>
    {!!resource.data && (
      <AdminPagination
        page={page}
        pageSize={pageSize}
        totalItems={resource.data.pagination.totalCount}
        totalPages={resource.data.pagination.totalPages}
        loading={resource.loading}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
        itemLabel="thông báo"
      />
    )}
  </>;
}

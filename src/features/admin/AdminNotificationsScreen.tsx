"use client";

import { useState } from "react";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import {
  AdminPagination,
  Badge,
  Card,
  NoData,
  PageHeading,
  TruncatedText,
} from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  adminNotificationsService,
  type InAppNotificationItemResponse,
} from "./services/admin-notifications.service";
import "./admin-ops.css";

export function AdminNotificationsScreen() {
  const [activeTab, setActiveTab] = useState<"notifications" | "event-logs">("notifications");

  // Notifications state
  const [notifPage, setNotifPage] = useState(1);
  const [notifPageSize, setNotifPageSize] = useState(10);
  const [notifUserId, setNotifUserId] = useState("");
  const [notifType, setNotifType] = useState("");
  const [notifStatus, setNotifStatus] = useState("");
  const [selectedNotif, setSelectedNotif] = useState<InAppNotificationItemResponse | null>(null);

  // Event Logs state
  const [eventPage, setEventPage] = useState(1);
  const [eventPageSize, setEventPageSize] = useState(10);
  const [sourceService, setSourceService] = useState("");
  const [eventType, setEventType] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  // Resource: Notifications
  const notifResource = useApiResource(
    `admin-notifications:${notifPage}:${notifPageSize}:${notifUserId}:${notifType}:${notifStatus}`,
    async (signal) => {
      if (activeTab !== "notifications") return null;
      try {
        return await adminNotificationsService.searchNotifications(
          {
            page: notifPage,
            pageSize: notifPageSize,
            userId: notifUserId || undefined,
            notificationType: notifType || undefined,
            status: notifStatus || undefined,
          },
          signal,
        );
      } catch {
        return {
          items: [],
          pagination: {
            pageIndex: 1,
            pageSize: notifPageSize,
            totalCount: 0,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          },
        };
      }
    },
  );

  // Resource: Event Logs
  const eventLogsResource = useApiResource(
    `admin-event-logs:${eventPage}:${eventPageSize}:${sourceService}:${eventType}`,
    async (signal) => {
      if (activeTab !== "event-logs") return null;
      try {
        return await adminNotificationsService.listEventLogs(
          {
            page: eventPage,
            pageSize: eventPageSize,
            sourceService: sourceService || undefined,
            eventType: eventType || undefined,
          },
          signal,
        );
      } catch {
        return {
          items: [],
          pagination: {
            pageIndex: 1,
            pageSize: eventPageSize,
            totalCount: 0,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          },
        };
      }
    },
  );

  // Resource: Event Log Detail
  const eventDetailResource = useApiResource(
    `admin-event-log-detail:${selectedEventId}`,
    async (signal) => {
      if (!selectedEventId) return null;
      try {
        return await adminNotificationsService.getEventLog(selectedEventId, signal);
      } catch {
        return null;
      }
    },
  );

  const notifItems = notifResource.data?.items ?? [];
  const eventItems = eventLogsResource.data?.items ?? [];

  return (
    <div className="page-stack">
      <PageHeading
        overline="Giám sát & Thông báo"
        title="Lịch sử thông báo & Nhật ký sự kiện"
        description="Tra cứu lịch sử phát thông báo toàn sàn và theo dõi nhật ký sự kiện đồng bộ từ các microservices."
        action={
          <div className="action-row admin-ops-row-actions">
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={activeTab === "notifications" ? notifResource.loading : eventLogsResource.loading}
              onClick={() => {
                if (activeTab === "notifications") {
                  notifResource.reload();
                } else {
                  eventLogsResource.reload();
                }
              }}
            >
              {(activeTab === "notifications" ? notifResource.loading : eventLogsResource.loading)
                ? "Đang làm mới…"
                : "Làm mới dữ liệu"}
            </button>
          </div>
        }
      />

      <FluidChoiceBar ariaLabel="Phân hệ thông báo và nhật ký sự kiện" options={[{ value: "notifications", label: "Lịch sử thông báo" }, { value: "event-logs", label: "Nhật ký sự kiện (Event Logs)" }]} value={activeTab} onChange={setActiveTab} />

      {/* TAB 1: LỊCH SỬ THÔNG BÁO */}
      {activeTab === "notifications" && (
        <Card>
          <div className="toolbar">
            <label className="field-wrap" style={{ flex: 1, minWidth: "220px" }}>
              Mã người dùng (User ID)
              <input
                className="field"
                placeholder="UUID người nhận..."
                value={notifUserId}
                onChange={(e) => {
                  setNotifUserId(e.target.value);
                  setNotifPage(1);
                }}
              />
            </label>

            <label className="field-wrap" style={{ minWidth: "180px" }}>
              Loại thông báo
              <select
                className="select-field"
                value={notifType}
                onChange={(e) => {
                  setNotifType(e.target.value);
                  setNotifPage(1);
                }}
              >
                <option value="">Tất cả loại</option>
                <option value="AUCTION">Đấu giá</option>
                <option value="ORDER">Đơn hàng</option>
                <option value="WALLET">Ví tiền</option>
                <option value="SYSTEM">Hệ thống</option>
                <option value="ACCOUNT">Tài khoản</option>
              </select>
            </label>

            <label className="field-wrap" style={{ minWidth: "150px" }}>
              Trạng thái đọc
              <select
                className="select-field"
                value={notifStatus}
                onChange={(e) => {
                  setNotifStatus(e.target.value);
                  setNotifPage(1);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="SENT">Chưa đọc</option>
                <option value="READ">Đã đọc</option>
              </select>
            </label>
          </div>

          {notifResource.error && (
            <Notice tone="danger" role="alert" className="admin-ops-inset">
              {notifResource.error instanceof ApiError
                ? notifResource.error.message
                : "Không thể nạp lịch sử thông báo."}
            </Notice>
          )}

          {notifResource.loading ? (
            <NoData title="Đang nạp lịch sử thông báo…" />
          ) : notifItems.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table admin-ops-fixed-table">
                <thead>
                  <tr>
                    <th style={{ width: "14%" }}>Mã thông báo</th>
                    <th style={{ width: "14%" }}>Người nhận</th>
                    <th style={{ width: "14%" }}>Phân loại</th>
                    <th style={{ width: "34%" }}>Tiêu đề & Nội dung</th>
                    <th style={{ width: "12%" }}>Trạng thái</th>
                    <th style={{ width: "12%" }}>Thời gian gửi</th>
                  </tr>
                </thead>
                <tbody>
                  {notifItems.map((item) => (
                    <tr
                      key={item.id}
                      className="clickable-row"
                      onClick={() => setSelectedNotif(item)}
                      title="Nhấn để xem chi tiết thông báo"
                    >
                      <td>
                        <code>{item.id.slice(0, 8)}…</code>
                      </td>
                      <td>
                        <code>{item.userId.slice(0, 8)}…</code>
                      </td>
                      <td>
                        <Badge tone="indigo">{item.notificationType || "Chung"}</Badge>
                      </td>
                      <td>
                        <strong><TruncatedText text={item.title || "—"} label="Tiêu đề thông báo" maxWidth={240} /></strong>
                        <p className="admin-ops-cell-sub">
                          <TruncatedText text={item.body || "—"} label="Nội dung thông báo" maxWidth={340} />
                        </p>
                      </td>
                      <td>
                        <Badge tone={item.isRead ? "green" : "amber"}>
                          {item.isRead ? "Đã đọc" : "Chưa đọc"}
                        </Badge>
                      </td>
                      <td>
                        {new Date(item.createdAt).toLocaleString("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <NoData title="Không tìm thấy lịch sử thông báo nào phù hợp." />
          )}

          <AdminPagination
            page={notifResource.data?.pagination?.pageIndex ?? notifPage}
            pageSize={notifResource.data?.pagination?.pageSize ?? notifPageSize}
            totalItems={notifResource.data?.pagination?.totalCount ?? 0}
            onPageChange={setNotifPage}
            onPageSizeChange={(size) => { setNotifPage(1); setNotifPageSize(size); }}
            loading={notifResource.loading}
          />
        </Card>
      )}

      {/* TAB 2: NHẬT KÝ SỰ KIỆN (EVENT LOGS) */}
      {activeTab === "event-logs" && (
        <Card>
          <div className="toolbar">
            <label className="field-wrap" style={{ minWidth: "180px" }}>
              Dịch vụ phát sinh (Service)
              <select
                className="select-field"
                value={sourceService}
                onChange={(e) => {
                  setSourceService(e.target.value);
                  setEventPage(1);
                }}
              >
                <option value="">Tất cả dịch vụ</option>
                <option value="AuctionService">AuctionService</option>
                <option value="CatalogService">CatalogService</option>
                <option value="CommerceService">CommerceService</option>
                <option value="UserService">UserService</option>
                <option value="WalletService">WalletService</option>
                <option value="FulfillmentService">FulfillmentService</option>
              </select>
            </label>

            <label className="field-wrap" style={{ flex: 1, minWidth: "220px" }}>
              Tên sự kiện (EventType)
              <input
                className="field"
                placeholder="Ví dụ: OrderCreated, BidPlaced..."
                value={eventType}
                onChange={(e) => {
                  setEventType(e.target.value);
                  setEventPage(1);
                }}
              />
            </label>
          </div>

          {eventLogsResource.error && (
            <Notice tone="danger" role="alert" className="admin-ops-inset">
              {eventLogsResource.error instanceof ApiError
                ? eventLogsResource.error.message
                : "Không thể nạp danh sách sự kiện."}
            </Notice>
          )}

          {eventLogsResource.loading ? (
            <NoData title="Đang nạp nhật ký sự kiện…" />
          ) : eventItems.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table admin-ops-fixed-table">
                <thead>
                  <tr>
                    <th style={{ width: "18%" }}>Dịch vụ nguồn</th>
                    <th style={{ width: "26%" }}>Loại sự kiện</th>
                    <th style={{ width: "22%" }}>Tác nhân thực hiện</th>
                    <th style={{ width: "18%" }}>Mã tham chiếu Trace</th>
                    <th style={{ width: "16%" }}>Thời điểm phát sinh</th>
                  </tr>
                </thead>
                <tbody>
                  {eventItems.map((evt) => (
                    <tr
                      key={evt.id}
                      className="clickable-row"
                      onClick={() => setSelectedEventId(evt.id)}
                      title="Nhấn để xem payload & metadata sự kiện"
                    >
                      <td>
                        <strong>{evt.sourceService}</strong>
                      </td>
                      <td>
                        <code>{evt.eventType}</code>
                      </td>
                      <td>
                        {evt.actorId ? (
                          <span>
                            <code>{evt.actorId.slice(0, 8)}…</code>
                            {evt.actorRole && (
                              <span className="admin-ops-actor-role">
                                <Badge tone="sky">{evt.actorRole}</Badge>
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="admin-ops-muted">Hệ thống</span>
                        )}
                      </td>
                      <td>
                        {evt.traceId ? <code>{evt.traceId.slice(0, 10)}…</code> : "—"}
                      </td>
                      <td>
                        {new Date(evt.occurredAt).toLocaleString("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <NoData title="Chưa có bản ghi nhật ký sự kiện nào được ghi nhận." />
          )}

          <AdminPagination
            page={eventLogsResource.data?.pagination?.pageIndex ?? eventPage}
            pageSize={eventLogsResource.data?.pagination?.pageSize ?? eventPageSize}
            totalItems={eventLogsResource.data?.pagination?.totalCount ?? 0}
            onPageChange={setEventPage}
            onPageSizeChange={(size) => { setEventPage(1); setEventPageSize(size); }}
            loading={eventLogsResource.loading}
          />
        </Card>
      )}

      {/* Modal Chi tiết Thông báo */}
      {selectedNotif && (
        <Modal open title="Chi tiết thông báo" onClose={() => setSelectedNotif(null)}>
          <div className="admin-ops-detail">
            <p className="admin-ops-muted">
              Mã: <code>{selectedNotif.id}</code>
            </p>

            <div className="admin-ops-facts">
              <div className="info-row">
                <span>Người nhận:</span>
                <code>{selectedNotif.userId}</code>
              </div>
              <div className="info-row">
                <span>Phân loại:</span>
                <Badge tone="indigo">{selectedNotif.notificationType || "Chung"}</Badge>
              </div>
              <div className="info-row">
                <span>Trạng thái:</span>
                <Badge tone={selectedNotif.isRead ? "green" : "amber"}>
                  {selectedNotif.isRead ? "Đã đọc" : "Chưa đọc"}
                </Badge>
              </div>
              <div className="info-row">
                <span>Thời gian gửi:</span>
                <strong>{new Date(selectedNotif.createdAt).toLocaleString("vi-VN")}</strong>
              </div>
            </div>

            <div>
              <span className="admin-ops-label">Tiêu đề:</span>
              <p className="admin-ops-message-title">{selectedNotif.title || "—"}</p>
            </div>

            <div>
              <span className="admin-ops-label">Nội dung chi tiết:</span>
              <p className="admin-ops-message-body">
                {selectedNotif.body || "—"}
              </p>
            </div>

            {selectedNotif.payload && (
              <div>
                <span className="admin-ops-label">Dữ liệu Payload:</span>
                <pre className="admin-ops-code">
                  {(() => {
                    try {
                      return JSON.stringify(JSON.parse(selectedNotif.payload), null, 2);
                    } catch {
                      return selectedNotif.payload;
                    }
                  })()}
                </pre>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Modal Chi tiết Event Log */}
      {selectedEventId && (
        <Modal open title="Chi tiết sự kiện hệ thống" onClose={() => setSelectedEventId(null)}>
          <div className="admin-ops-detail">
            <p className="admin-ops-muted">
              Mã sự kiện: <code>{selectedEventId}</code>
            </p>

            {eventDetailResource.loading ? (
              <NoData title="Đang tải dữ liệu Payload & Headers…" />
            ) : eventDetailResource.data ? (
              <div>
                <div className="admin-ops-facts">
                  <div className="info-row">
                    <span>Dịch vụ nguồn:</span>
                    <strong>{eventDetailResource.data.summary.sourceService}</strong>
                  </div>
                  <div className="info-row">
                    <span>Loại sự kiện:</span>
                    <code>{eventDetailResource.data.summary.eventType}</code>
                  </div>
                  <div className="info-row">
                    <span>Actor ID:</span>
                    <code>{eventDetailResource.data.summary.actorId || "N/A"}</code>
                  </div>
                  <div className="info-row">
                    <span>Trace ID:</span>
                    <code>{eventDetailResource.data.summary.traceId || "N/A"}</code>
                  </div>
                </div>

                <div>
                  <span className="admin-ops-label">Message Payload (JSON):</span>
                  <pre className="admin-ops-code admin-ops-code-short">
                    {JSON.stringify(eventDetailResource.data.payload, null, 2)}
                  </pre>
                </div>

                {eventDetailResource.data.headers && (
                  <div>
                    <span className="admin-ops-label">Correlation Headers:</span>
                    <pre className="admin-ops-code">
                      {JSON.stringify(eventDetailResource.data.headers, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <NoData title="Không tìm thấy chi tiết sự kiện." />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

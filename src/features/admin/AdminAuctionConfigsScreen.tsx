"use client";

import { useState, type FormEvent } from "react";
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
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  adminAuctionConfigsService,
  type AuctionConfigDto,
  type AuctionConfigHistoryItemDto,
} from "./services/admin-auction-configs.service";
import { extractAdminError } from "./services/admin-helpers";
import "@/features/auction/auction-portal.css";

export function AdminAuctionConfigsScreen() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedConfigKey, setSelectedConfigKey] = useState<string>("DEFAULT_AUCTION_POLICY");
  const [historyPage, setHistoryPage] = useState(1);

  // Edit form state
  const [form, setForm] = useState({
    antiSnipingExtensionMinutes: "5",
    maxExtensionCount: "3",
    defaultBidStepPercent: "10",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [saved, setSaved] = useState("");

  const configsResource = useApiResource(
    `admin-auction-configs:${page}:${pageSize}`,
    (signal) => adminAuctionConfigsService.list(page, pageSize, signal),
    { keepPreviousData: true },
  );

  const historyResource = useApiResource(
    historyModalOpen ? `admin-auction-config-history:${selectedConfigKey}:${historyPage}` : null,
    async (signal) => {
      return adminAuctionConfigsService.history(selectedConfigKey, historyPage, 10, signal);
    },
    { keepPreviousData: true },
  );

  function openEdit(config: AuctionConfigDto) {
    const val = config.value || {};
    setForm({
      antiSnipingExtensionMinutes: String(val.antiSnipingExtensionMinutes ?? 5),
      maxExtensionCount: String(val.maxExtensionCount ?? 3),
      defaultBidStepPercent: String(val.defaultBidStepPercent ?? 10),
    });
    setSelectedConfigKey(config.configKey);
    setEditModalOpen(true);
    setError(null);
    setSaved("");
  }

  function openHistory(configKey: string) {
    setSelectedConfigKey(configKey);
    setHistoryPage(1);
    setHistoryModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved("");

    const minutes = Number(form.antiSnipingExtensionMinutes);
    const count = Number(form.maxExtensionCount);
    const bidStepPercent = Number(form.defaultBidStepPercent);

    if (Number.isNaN(minutes) || minutes < 1 || minutes > 60) {
      setError({ message: "Thời gian gia hạn chống tỉa giá phải từ 1 đến 60 phút." });
      setBusy(false);
      return;
    }
    if (Number.isNaN(count) || count < 0 || count > 20) {
      setError({ message: "Số lần gia hạn tối đa phải từ 0 đến 20 lần." });
      setBusy(false);
      return;
    }
    if (!Number.isFinite(bidStepPercent) || bidStepPercent <= 0 || bidStepPercent > 100 || Math.round(bidStepPercent * 100) !== bidStepPercent * 100) {
      setError({ message: "Bước giá mặc định phải lớn hơn 0%, tối đa 100% và có nhiều nhất 2 chữ số thập phân." });
      setBusy(false);
      return;
    }

    try {
      await adminAuctionConfigsService.update({
        antiSnipingExtensionMinutes: minutes,
        maxExtensionCount: count,
        defaultBidStepPercent: bidStepPercent,
      });
      setSaved("Đã phát hành phiên bản cấu hình quy tắc đấu giá mới thành công!");
      configsResource.reload();
      setTimeout(() => setEditModalOpen(false), 1200);
    } catch (cause) {
      if (cause instanceof ApiError) {
        setError({ message: cause.message, traceId: cause.traceId });
      } else {
        setError(extractAdminError(cause, "Không thể cập nhật cấu hình quy tắc đấu giá."));
      }
    } finally {
      setBusy(false);
    }
  }

  const items = configsResource.data?.items ?? [];

  return (
    <>
      <PageHeading
        overline="Quản trị đấu giá"
        title="Cấu hình quy tắc đấu giá"
        description="Quản lý các tham số vận hành chống tỉa giá (Anti-sniping) và lịch sử các phiên bản quy tắc toàn sàn."
        action={
          <button
            type="button"
            className="button button-secondary button-small"
            disabled={configsResource.loading}
            onClick={configsResource.reload}
          >
            {configsResource.loading ? "Đang làm mới…" : "Làm mới dữ liệu"}
          </button>
        }
      />

      {saved && <Notice tone="success" role="status">{saved}</Notice>}
      {configsResource.error && <ErrorState cause={configsResource.error} operation="read" onRetry={configsResource.reload} title="Không tải được cấu hình đấu giá" />}

      <Card className="ap-table-card">
        {configsResource.loading ? (
          <NoData title="Đang nạp cấu hình quy tắc đấu giá…" />
        ) : configsResource.error ? (
          <NoData title="Không tải được cấu hình đấu giá" />
        ) : items.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table ap-config-table">
              <thead>
                <tr>
                  <th>Khóa cấu hình (Key)</th>
                  <th>Gia hạn chống sniping</th>
                  <th>Số lần gia hạn tối đa</th>
                  <th>Bước giá mặc định</th>
                  <th>Phiên bản</th>
                  <th>Trạng thái</th>
                  <th>Cập nhật gần nhất</th>
                  <th className="ap-right" style={{ width: 180 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((cfg) => {
                  const val = cfg.value || {};
                  return (
                    <tr
                      key={cfg.configId}
                      className="clickable-row"
                      onClick={() => openEdit(cfg)}
                      title="Nhấn để xem & chỉnh sửa cấu hình đấu giá"
                    >
                      <td>
                        <code>{cfg.configKey}</code>
                        {cfg.description && (
                          <small>
                            <TruncatedText text={cfg.description} label="Mô tả cấu hình đấu giá" maxWidth={200} />
                          </small>
                        )}
                      </td>
                      <td>
                        <strong>{val.antiSnipingExtensionMinutes ?? "—"} phút</strong>
                      </td>
                      <td>
                        <strong>{val.maxExtensionCount ?? "—"} lần</strong>
                      </td>
                      <td><strong>{val.defaultBidStepPercent ?? "—"}%</strong></td>
                      <td>
                        <Badge tone="indigo">v{cfg.version}</Badge>
                      </td>
                      <td>
                        <Badge tone={cfg.isActive ? "green" : "slate"}>
                          {cfg.isActive ? "Đang áp dụng" : "Không kích hoạt"}
                        </Badge>
                      </td>
                      <td>
                        {new Date(cfg.updatedAt).toLocaleString("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="ap-right">
                        <div className="ap-row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEdit(cfg);
                            }}
                          >
                            Chỉnh sửa
                          </button>
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={(e) => {
                              e.stopPropagation();
                              openHistory(cfg.configKey);
                            }}
                          >
                            Lịch sử
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <NoData title="Chưa có bản ghi cấu hình đấu giá nào." />
        )}

        <AdminPagination
          page={configsResource.data?.pagination?.pageIndex ?? page}
          pageSize={configsResource.data?.pagination?.pageSize ?? pageSize}
          totalItems={configsResource.data?.pagination?.totalCount ?? items.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
          loading={configsResource.loading}
        />
      </Card>

      {/* Modal Chỉnh sửa cấu hình */}
      {editModalOpen && (
        <Modal
          open
          title="Cập nhật quy tắc chống tỉa giá"
          busy={busy}
          onClose={() => setEditModalOpen(false)}
          footer={<>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setEditModalOpen(false)}
            >
              Hủy
            </button>
            <button type="submit" form="auction-config-edit-form" className="button button-primary" disabled={busy}>
              {busy ? "Đang lưu…" : "Ban hành phiên bản mới"}
            </button>
          </>}
        >
          <p className="ap-hint">
            Phiên bản mới sẽ áp dụng cho tất cả các phiên đấu giá tạo sau thời điểm này.
          </p>

          {error && (
            <Notice as="div" tone="danger" role="alert">
              <p>{error.message}</p>
            </Notice>
          )}

          <form id="auction-config-edit-form" className="ap-dialog-form" onSubmit={handleSubmit}>
            <label className="field-wrap">
              <span>Thời gian tự động gia hạn thêm (phút) <span className="ap-required">*</span></span>
              <input
                type="number"
                className="field"
                required
                min={1}
                max={60}
                value={form.antiSnipingExtensionMinutes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, antiSnipingExtensionMinutes: e.target.value }))
                }
              />
              <small>
                Số phút được cộng thêm khi có lượt đặt giá hợp lệ trong những phút cuối phiên.
              </small>
            </label>

            <label className="field-wrap">
              <span>Số lần gia hạn tối đa cho phép (lần) <span className="ap-required">*</span></span>
              <input
                type="number"
                className="field"
                required
                min={0}
                max={20}
                value={form.maxExtensionCount}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, maxExtensionCount: e.target.value }))
                }
              />
              <small>
                Giới hạn số lần gia hạn tối đa để tránh phiên đấu giá kéo dài vô hạn.
              </small>
            </label>
            <label className="field-wrap">
              Bước giá mặc định (%)
              <input type="number" className="field" required min={0.01} max={100} step={0.01} value={form.defaultBidStepPercent} onChange={(event) => setForm((previous) => ({ ...previous, defaultBidStepPercent: event.target.value }))} />
              <small>Dùng khi phiên đấu giá không nhập bước giá riêng.</small>
            </label>
          </form>
        </Modal>
      )}

      {/* Modal Lịch sử các phiên bản */}
      {historyModalOpen && (
        <Modal open title="Lịch sử phiên bản cấu hình" onClose={() => setHistoryModalOpen(false)}>
          <p className="ap-dialog-code">
            Khóa cấu hình: <code>{selectedConfigKey}</code>
          </p>

          {historyResource.loading ? (
            <NoData title="Đang tải lịch sử phiên bản…" />
          ) : historyResource.error ? (
            <ErrorState cause={historyResource.error} operation="read" onRetry={historyResource.reload} title="Không tải được lịch sử cấu hình" />
          ) : historyResource.data?.items?.length ? (
            <div className="table-scroll">
              <table className="data-table ap-history-table">
                <thead>
                  <tr>
                    <th>Phiên bản</th>
                    <th>Giá trị áp dụng</th>
                    <th>Các trường thay đổi</th>
                    <th>Thời điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {historyResource.data.items.map((item: AuctionConfigHistoryItemDto) => {
                    const val = item.value || {};
                    return (
                      <tr key={item.configId + item.version}>
                        <td>
                          <Badge tone={item.isActive ? "green" : "slate"}>
                            v{item.version} {item.isActive ? "(Hiện tại)" : ""}
                          </Badge>
                        </td>
                        <td>
                          <div>Gia hạn: <strong>{val.antiSnipingExtensionMinutes ?? "—"}p</strong></div>
                          <div>Tối đa: <strong>{val.maxExtensionCount ?? "—"} lần</strong></div>
                          <div>Bước giá: <strong>{val.defaultBidStepPercent ?? "—"}%</strong></div>
                        </td>
                        <td>
                          {item.changes && item.changes.length > 0 ? (
                            item.changes.map((ch, idx) => (
                              <div key={idx} className="ap-changes">
                                <code>{ch.field}</code>: {String(ch.oldValue ?? "null")} →{" "}
                                <strong>{String(ch.newValue ?? "null")}</strong>
                              </div>
                            ))
                          ) : (
                            <span className="ap-muted">Khởi tạo ban đầu</span>
                          )}
                        </td>
                        <td>
                          {new Date(item.updatedAt).toLocaleString("vi-VN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <NoData title="Chưa có dữ liệu lịch sử thay đổi phiên bản." />
          )}
        </Modal>
      )}
    </>
  );
}

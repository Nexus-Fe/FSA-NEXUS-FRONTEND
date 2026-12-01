"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AdminPagination,
  Badge,
  ButtonLink,
  Card,
  NoData,
  PageHeading,
  TruncatedText,
} from "@/components/ui/Primitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { ROUTES } from "@/constants/routes";
import { resolveImageUrl } from "@/lib/presentation";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  productModerationService,
  type AdminProductItem,
  type ModerateProductPayload,
} from "@/features/staff/services/product-moderation.service";
import { describeError, formatError } from "@/lib/errors/error-messages";
import "@/features/auction/auction-portal.css";

const statuses = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "PendingApproval", label: "Chờ duyệt" },
  { value: "Active", label: "Đã duyệt / Sẵn sàng đấu giá" },
  { value: "Rejected", label: "Bị từ chối" },
  { value: "Suspended", label: "Bị đình chỉ / tạm khóa" },
  { value: "Draft", label: "Bản nháp" },
];

function statusLabel(status: string, statusReason?: string | null): string {
  const val = status?.toUpperCase();
  const reason = statusReason?.toUpperCase();
  if (val === "PENDINGAPPROVAL" || val === "PENDING_APPROVAL") return "Chờ duyệt";
  if (val === "ACTIVE") return "Đã duyệt";
  if (val === "REJECTED" || (val === "DRAFT" && reason === "REJECTED")) return "Bị từ chối";
  if (val === "SUSPENDED" || (val === "INACTIVE" && reason === "ADMINLOCKED")) return "Bị đình chỉ";
  if (val === "INACTIVE") return "Tạm ngưng";
  if (val === "DRAFT") return "Bản nháp";
  return status || "—";
}

function statusTone(status: string, statusReason?: string | null): "sky" | "green" | "amber" | "slate" | "red" {
  const val = status?.toUpperCase();
  const reason = statusReason?.toUpperCase();
  if (val === "ACTIVE") return "green";
  if (val === "PENDINGAPPROVAL" || val === "PENDING_APPROVAL") return "amber";
  if (val === "REJECTED" || val === "SUSPENDED" || (val === "DRAFT" && reason === "REJECTED") || (val === "INACTIVE" && reason === "ADMINLOCKED")) return "red";
  return "slate";
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(date)
    : "—";
}

export function AdminAuctionProductsScreen() {
  const [status, setStatus] = useState("");
  const [keyword, setKeyword] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal / Action state
  const [selectedProduct, setSelectedProduct] = useState<AdminProductItem | null>(null);
  const [action, setAction] = useState<"APPROVE" | "REJECT" | "SUSPEND" | "UNLOCK">("APPROVE");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [success, setSuccess] = useState("");

  const resource = useApiResource(
    `admin-auction-products:${page}:${pageSize}:${status}:${keyword}`,
    (signal) =>
      productModerationService.list(
        {
          page,
          pageSize,
          saleType: "Auction",
          status: status || undefined,
          keyword: keyword || undefined,
          sortBy: "createdat",
          sortDirection: "desc",
        },
        signal,
      ),
    { keepPreviousData: true },
  );

  const products = resource.data?.items ?? [];

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    setKeyword(searchInput.trim());
    setPage(1);
  }

  function openModerate(product: AdminProductItem) {
    setSelectedProduct(product);
    const upper = product.status?.toUpperCase();
    if (upper === "SUSPENDED" || (upper === "INACTIVE" && product.statusReason?.toUpperCase() === "ADMINLOCKED")) {
      setAction("UNLOCK");
    } else if (upper === "ACTIVE") {
      setAction("SUSPEND");
    } else {
      setAction("APPROVE");
    }
    setReason("");
    setError(null);
    setSuccess("");
  }

  async function handleModerateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;

    if ((action === "REJECT" || action === "SUSPEND") && !reason.trim()) {
      setError({ message: "Vui lòng nhập lý do khi Từ chối hoặc Đình chỉ sản phẩm." });
      return;
    }

    setBusy(true);
    setError(null);
    setSuccess("");

    try {
      const payload: ModerateProductPayload = {
        action,
        reason: reason.trim() || undefined,
      };
      await productModerationService.moderate(selectedProduct.productId, payload);
      setSuccess(`Đã xử lý sản phẩm thành công (${action}).`);
      resource.reload();
      setTimeout(() => {
        setSelectedProduct(null);
      }, 1200);
    } catch (cause) {
      setError({ message: formatError(describeError(cause, { operation: "write" })), traceId: cause instanceof ApiError ? cause.traceId : undefined });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        overline="Quản trị hệ thống · Phân hệ Đấu giá"
        title="Quản lý sản phẩm đấu giá"
        description="Toàn bộ sản phẩm được đăng ký cho các phiên đấu giá trên sàn, sắp xếp theo thời gian tạo mới nhất."
        action={
          <div className="action-row">
            <ButtonLink href={ROUTES.admin.auctions} variant="secondary">
              <Icon name="gavel" size={16} /> Danh sách phiên đấu giá
            </ButtonLink>
            <ButtonLink href={ROUTES.admin.auctionOps} variant="secondary">
              Vận hành đấu giá
            </ButtonLink>
          </div>
        }
      />

      {/* Filter bar */}
      <Card className="card-pad ap-filter-card">
        <form onSubmit={handleSearch} className="ops-filters ap-search">
          <label className="field-wrap">
            <span>Tìm kiếm sản phẩm đấu giá</span>
            <input
              className="field"
              placeholder="Tên sản phẩm, thương hiệu..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="field-wrap">
            <span>Lọc theo trạng thái</span>
            <select
              className="select-field"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {statuses.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="ap-search-actions">
            <button type="submit" className="button button-primary">
              Tìm kiếm
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setSearchInput("");
                setKeyword("");
                setStatus("");
                setPage(1);
              }}
            >
              Xóa lọc
            </button>
          </div>
        </form>
      </Card>

      {/* Main Table */}
      {resource.error && <ErrorState cause={resource.error} operation="read" onRetry={resource.reload} />}
      <Card className="ap-table-card">

        {resource.loading && !resource.data ? (
          <TableSkeleton rows={5} cols={7} label="Đang tải danh sách sản phẩm đấu giá…" />
        ) : products.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table ap-products-table">
              <thead>
                <tr>
                  <th style={{ width: 80 }}>Ảnh</th>
                  <th style={{ width: "24%" }}>Tên sản phẩm</th>
                  <th style={{ width: "14%" }}>Danh mục</th>
                  <th style={{ width: "18%" }}>Gian hàng / Seller</th>
                  <th style={{ width: "16%" }}>Trạng thái</th>
                  <th style={{ width: "16%" }}>Ngày tạo (Mới nhất)</th>
                  <th className="ap-right" style={{ width: 120 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr
                    key={p.productId}
                    className="clickable-row"
                    onClick={() => openModerate(p)}
                    title="Nhấn để xem chi tiết & kiểm duyệt sản phẩm đấu giá"
                  >
                    <td>
                      <ThumbnailBox
                        src={resolveImageUrl(p.primaryImageUrl ?? null)}
                        alt={p.name}
                        size={48}
                      />
                    </td>
                    <td>
                      <strong>
                        <TruncatedText text={p.name} label="Tên sản phẩm" block />
                      </strong>
                      {p.brand && <div className="ap-sub">{p.brand}</div>}
                    </td>
                    <td>
                      <TruncatedText text={p.categoryName || "—"} label="Danh mục" block />
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/admin/sellers/${p.sellerId}`}
                        className="ap-seller-link"
                        title="Bấm để xem hồ sơ gian hàng người bán"
                      >
                        <Icon name="store" size={13} />
                        <code className="mono">{p.sellerId.slice(0, 8)}…</code>
                      </Link>
                    </td>
                    <td>
                      <Badge tone={statusTone(p.status, p.statusReason)}>
                        {statusLabel(p.status, p.statusReason)}
                      </Badge>
                      {p.statusReason && (
                        <div className="ap-sub">
                          {p.statusReason}
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="ap-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="button button-secondary button-small"
                        onClick={() => openModerate(p)}
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <NoData
            title={
              resource.loading
                ? "Đang tải danh sách sản phẩm đấu giá…"
                : resource.error
                  ? "Không thể tải danh sách sản phẩm đấu giá"
                  : "Không có sản phẩm đấu giá nào phù hợp"
            }
          />
        )}

        {resource.data && (
          <AdminPagination
            page={page}
            pageSize={resource.data.pageSize}
            totalItems={resource.data.total}
            loading={resource.loading}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
            itemLabel="sản phẩm đấu giá"
          />
        )}
      </Card>

      {/* Detail / Moderate Modal */}
      {selectedProduct && (
        <Modal
          open
          title="Chi tiết sản phẩm đấu giá"
          busy={busy}
          onClose={() => setSelectedProduct(null)}
          footer={<>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setSelectedProduct(null)}
            >
              Đóng
            </button>
            <button
              type="submit"
              form="admin-auction-moderate-form"
              className={`button ${action === "REJECT" || action === "SUSPEND" ? "button-danger" : "button-primary"}`}
              disabled={busy}
            >
              {busy ? "Đang xử lý…" : `Xác nhận: ${action === "APPROVE" ? "Duyệt" : action === "REJECT" ? "Từ chối" : action === "SUSPEND" ? "Đình chỉ" : "Mở khóa"}`}
            </button>
          </>}
        >
          <p className="ap-dialog-code">
            Mã sản phẩm: <code className="mono">{selectedProduct.productId}</code>
          </p>

          <div>
            {selectedProduct.primaryImageUrl && (
              <div className="ap-dialog-image">
                <ThumbnailBox
                  src={resolveImageUrl(selectedProduct.primaryImageUrl)}
                  alt={selectedProduct.name}
                  size={160}
                />
              </div>
            )}

            <div className="auth-fields">
              <div className="info-row">
                <span>Tên sản phẩm</span>
                <strong>{selectedProduct.name}</strong>
              </div>

              <div className="info-row">
                <span>Gian hàng sở hữu</span>
                <div className="ap-seller-id">
                  <code className="mono">
                    {selectedProduct.sellerId}
                  </code>
                  <Link
                    href={`/admin/sellers/${selectedProduct.sellerId}`}
                    className="button button-secondary button-small"
                    target="_blank"
                  >
                    <Icon name="store" size={13} /> Xem gian hàng
                  </Link>
                </div>
              </div>

              <div className="info-row">
                <span>Danh mục</span>
                <strong>{selectedProduct.categoryName || "—"}</strong>
              </div>

              {selectedProduct.brand && (
                <div className="info-row">
                  <span>Thương hiệu</span>
                  <strong>{selectedProduct.brand}</strong>
                </div>
              )}

              <div className="info-row">
                <span>Ngày đăng tải</span>
                <span className="tabular-nums">{formatDate(selectedProduct.createdAt)}</span>
              </div>

              <div className="info-row">
                <span>Trạng thái</span>
                <Badge tone={statusTone(selectedProduct.status, selectedProduct.statusReason)}>
                  {statusLabel(selectedProduct.status, selectedProduct.statusReason)}
                </Badge>
              </div>

              {selectedProduct.statusReason && (
                <div className="info-row">
                  <span>Lý do trạng thái</span>
                  <span>{selectedProduct.statusReason}</span>
                </div>
              )}
            </div>
          </div>

          {error && (
            <Notice tone="danger" role="alert">
              {error.message}
              {error.traceId && <small> (Trace: {error.traceId})</small>}
            </Notice>
          )}
          {success && <Notice tone="success" role="status">{success}</Notice>}

          {/* Quyết định kiểm duyệt của Admin */}
          <form id="admin-auction-moderate-form" onSubmit={handleModerateSubmit} className="ap-moderate">
            <h3 className="ap-subtitle">Thao tác kiểm duyệt</h3>

            <div className="action-row" role="group" aria-label="Thao tác kiểm duyệt">
              <button
                type="button"
                aria-pressed={action === "APPROVE"}
                disabled={busy}
                className={`button button-small ${action === "APPROVE" ? "button-primary" : "button-secondary"}`}
                onClick={() => setAction("APPROVE")}
              >
                Phê duyệt (Cho phép mở phiên)
              </button>

              <button
                type="button"
                aria-pressed={action === "REJECT"}
                disabled={busy}
                className={`button button-small ${action === "REJECT" ? "button-danger" : "button-secondary"}`}
                onClick={() => setAction("REJECT")}
              >
                Từ chối
              </button>

              <button
                type="button"
                aria-pressed={action === "SUSPEND"}
                disabled={busy}
                className={`button button-small ${action === "SUSPEND" ? "button-danger" : "button-secondary"}`}
                onClick={() => setAction("SUSPEND")}
              >
                Đình chỉ / Khóa sản phẩm
              </button>

              <button
                type="button"
                aria-pressed={action === "UNLOCK"}
                disabled={busy}
                className={`button button-small ${action === "UNLOCK" ? "button-primary" : "button-secondary"}`}
                onClick={() => setAction("UNLOCK")}
              >
                Mở khóa
              </button>
            </div>

            {(action === "REJECT" || action === "SUSPEND") && (
              <label className="field-wrap">
                <span>Lý do {action === "REJECT" ? "từ chối" : "đình chỉ"} (Bắt buộc)</span>
                <input
                  className="field"
                  required
                  placeholder="Nhập lý do gửi đến người bán..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}

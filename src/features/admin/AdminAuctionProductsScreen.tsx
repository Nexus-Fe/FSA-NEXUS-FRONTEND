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
      <Card className="card-pad" style={{ marginBottom: 16 }}>
        <form
          onSubmit={handleSearch}
          className="ops-filters"
          style={{ alignItems: "end", margin: 0 }}
        >
          <label className="field-wrap" style={{ margin: 0, flex: 1, minWidth: 240 }}>
            <span>Tìm kiếm sản phẩm đấu giá</span>
            <input
              className="field"
              placeholder="Tên sản phẩm, thương hiệu..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="field-wrap" style={{ margin: 0, minWidth: 200 }}>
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

          <div style={{ display: "flex", gap: "8px" }}>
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
      <Card>
        {resource.error && (
          <p role="alert" className="notice">
            {resource.error.message}
          </p>
        )}

        {resource.loading && !resource.data ? (
          <TableSkeleton rows={5} cols={7} label="Đang tải danh sách sản phẩm đấu giá…" />
        ) : products.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table" style={{ width: "100%", tableLayout: "fixed" }}>
              <thead>
                <tr>
                  <th style={{ width: 68 }}>Ảnh</th>
                  <th style={{ width: "32%" }}>Tên sản phẩm</th>
                  <th style={{ width: "16%" }}>Danh mục</th>
                  <th style={{ width: "20%" }}>Gian hàng / Seller</th>
                  <th style={{ width: "16%" }}>Trạng thái</th>
                  <th style={{ width: "16%" }}>Ngày tạo (Mới nhất)</th>
                  <th style={{ width: 100, textAlign: "right" }}>Thao tác</th>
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
                    <td style={{ padding: "12px 8px" }}>
                      <ThumbnailBox
                        src={resolveImageUrl(p.primaryImageUrl ?? null)}
                        alt={p.name}
                        size={48}
                      />
                    </td>
                    <td style={{ padding: "12px 10px", wordBreak: "break-word", overflowWrap: "anywhere", lineHeight: 1.45 }}>
                      <strong style={{ display: "block" }}>
                        <TruncatedText text={p.name} label="Tên sản phẩm" maxWidth={260} />
                      </strong>
                      {p.brand && <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.brand}</div>}
                    </td>
                    <td style={{ padding: "12px 10px" }}>
                      <TruncatedText text={p.categoryName || "—"} label="Danh mục" maxWidth={180} />
                    </td>
                    <td style={{ padding: "12px 10px" }} onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/admin/sellers/${p.sellerId}`}
                        style={{ color: "var(--primary)", fontWeight: 500, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 4 }}
                        title="Bấm để xem hồ sơ gian hàng người bán"
                      >
                        <Icon name="store" size={13} />
                        <code className="mono" style={{ fontSize: 12 }}>{p.sellerId.slice(0, 8)}…</code>
                      </Link>
                    </td>
                    <td style={{ padding: "12px 10px" }}>
                      <Badge tone={statusTone(p.status, p.statusReason)}>
                        {statusLabel(p.status, p.statusReason)}
                      </Badge>
                      {p.statusReason && (
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2, wordBreak: "break-word" }}>
                          {p.statusReason}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "12px 10px" }} className="tabular-nums">
                      {formatDate(p.createdAt)}
                    </td>
                    <td style={{ padding: "12px 10px", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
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
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setSelectedProduct(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) setSelectedProduct(null);
          }}
        >
          <section className="admin-modal" style={{ maxWidth: "680px", maxHeight: "90vh", overflowY: "auto" }}>
            <div className="admin-modal-heading">
              <div>
                <h2 id="product-modal-title">Chi tiết sản phẩm đấu giá</h2>
                <p className="admin-modal-desc">
                  Mã sản phẩm: <code className="mono">{selectedProduct.productId}</code>
                </p>
              </div>
              <button
                type="button"
                className="admin-modal-close-btn"
                aria-label="Đóng"
                onClick={() => setSelectedProduct(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: 16 }}>
              {selectedProduct.primaryImageUrl && (
                <div style={{ marginBottom: 14, display: "flex", justifyContent: "center" }}>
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
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <code className="mono" style={{ fontSize: 13, background: "var(--surface-muted, #f3f4f6)", padding: "2px 6px", borderRadius: 4 }}>
                      {selectedProduct.sellerId}
                    </code>
                    <Link
                      href={`/admin/sellers/${selectedProduct.sellerId}`}
                      className="button button-secondary button-small"
                      target="_blank"
                      style={{ padding: "2px 8px", fontSize: 12, textDecoration: "none" }}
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
                    <span style={{ color: "var(--muted)" }}>{selectedProduct.statusReason}</span>
                  </div>
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="notice" style={{ marginBottom: 16 }}>
                {error.message}
                {error.traceId && <small> (Trace: {error.traceId})</small>}
              </p>
            )}
            {success && <p role="status" className="form-success" style={{ marginBottom: 16 }}>{success}</p>}

            {/* Quyết định kiểm duyệt của Admin */}
            <form onSubmit={handleModerateSubmit} style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
              <h3 style={{ fontSize: 16, margin: "0 0 12px" }}>Thao tác kiểm duyệt</h3>

              <div className="field-wrap">
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: 12 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adminModAction"
                      checked={action === "APPROVE"}
                      onChange={() => setAction("APPROVE")}
                      disabled={busy}
                    />
                    <span>Phê duyệt (Cho phép mở phiên)</span>
                  </label>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adminModAction"
                      checked={action === "REJECT"}
                      onChange={() => setAction("REJECT")}
                      disabled={busy}
                    />
                    <span>Từ chối</span>
                  </label>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adminModAction"
                      checked={action === "SUSPEND"}
                      onChange={() => setAction("SUSPEND")}
                      disabled={busy}
                    />
                    <span>Đình chỉ / Khóa sản phẩm</span>
                  </label>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="adminModAction"
                      checked={action === "UNLOCK"}
                      onChange={() => setAction("UNLOCK")}
                      disabled={busy}
                    />
                    <span>Mở khóa</span>
                  </label>
                </div>
              </div>

              {(action === "REJECT" || action === "SUSPEND") && (
                <label className="field-wrap" style={{ marginBottom: 14 }}>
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

              <div className="action-row" style={{ marginTop: 16 }}>
                <button
                  type="submit"
                  className={`button ${action === "REJECT" || action === "SUSPEND" ? "button-danger" : "button-primary"}`}
                  disabled={busy}
                >
                  {busy ? "Đang xử lý…" : `Xác nhận: ${action === "APPROVE" ? "Duyệt" : action === "REJECT" ? "Từ chối" : action === "SUSPEND" ? "Đình chỉ" : "Mở khóa"}`}
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => setSelectedProduct(null)}
                >
                  Đóng
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

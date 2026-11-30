"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AdminPagination,
  Badge,
  Card,
  NoData,
  PageHeading,
  TruncatedText,
} from "@/components/ui/Primitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { resolveImageUrl } from "@/lib/presentation";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  productModerationService,
  type AdminProductItem,
  type ModerateProductPayload,
} from "./services/product-moderation.service";
import { describeError, formatError } from "@/lib/errors/error-messages";
import "./staff.css";

type SaleTypeTab = "Regular" | "Auction";

const TABS: Array<{ value: SaleTypeTab; label: string }> = [
  { value: "Regular", label: "Sản phẩm thường" },
  { value: "Auction", label: "Sản phẩm đấu giá" },
];

const statuses = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "PendingApproval", label: "Chờ duyệt" },
  { value: "Active", label: "Đang hoạt động / Đã duyệt" },
  { value: "Rejected", label: "Bị từ chối" },
  { value: "Suspended", label: "Bị đình chỉ / tạm khóa" },
  { value: "Draft", label: "Bản nháp" },
];

function statusLabel(status: string, statusReason?: string | null): string {
  const val = status?.toUpperCase();
  const reason = statusReason?.toUpperCase();
  if (val === "PENDINGAPPROVAL" || val === "PENDING_APPROVAL") return "Chờ duyệt";
  if (val === "ACTIVE") return "Đang hoạt động";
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

function formatPrice(amount?: number | null): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(date)
    : "—";
}

export function StaffProductModerationScreen() {
  const [tab, setTab] = useState<SaleTypeTab>("Regular");
  const [status, setStatus] = useState("PendingApproval");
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
    `staff-products:${tab}:${page}:${pageSize}:${status}:${keyword}`,
    (signal) =>
      productModerationService.list(
        {
          page,
          pageSize,
          saleType: tab,
          status: status || undefined,
          keyword: keyword || undefined,
          sortBy: "createdat",
          sortDirection: "desc",
        },
        signal,
      ),
  );

  const products = resource.data?.items ?? [];

  function handleTabChange(nextTab: SaleTypeTab) {
    setTab(nextTab);
    setPage(1);
  }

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
    <div className="page-stack">
      <PageHeading
        overline="Nghiệp vụ Staff · Gian hàng & Sản phẩm"
        title="Quản lý & Duyệt sản phẩm"
        description="Kiểm tra thông tin chi tiết, gian hàng người bán, phê duyệt hoặc tạm đình chỉ sản phẩm vi phạm quy định sàn."
        action={
          <div className="action-row staff-page-actions">
            <Link className="button button-secondary" href="/staff/sellers">
              Duyệt người bán
            </Link>
            <Link className="button button-secondary" href="/staff/warehouses">
              Quản lý kho
            </Link>
            <Link className="button button-secondary" href="/staff/product-reports">
              Báo cáo sản phẩm
            </Link>
          </div>
        }
      />

      {/* Tabs phân tách rõ rệt: Sản phẩm thường vs Sản phẩm đấu giá */}
      <div>
        <FluidChoiceBar
          ariaLabel="Phân loại sản phẩm"
          options={TABS}
          value={tab}
          onChange={handleTabChange}
        />
      </div>

      {/* Filter bar */}
      <Card className="card-pad">
        <form onSubmit={handleSearch} className="staff-filters">
          <label className="field-wrap staff-grow">
            <span>Tìm kiếm sản phẩm</span>
            <input
              className="field"
              placeholder={`Tên ${tab === "Regular" ? "sản phẩm thường" : "sản phẩm đấu giá"}, thương hiệu...`}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>

          <label className="field-wrap">
            <span>Trạng thái kiểm duyệt</span>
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
        </form>
      </Card>

      {/* Main Table */}
      <Card>
        {resource.error && <ErrorState cause={resource.error} operation="read" onRetry={resource.reload} />}

        {resource.loading && !resource.data ? (
          <TableSkeleton rows={5} cols={7} label="Đang tải danh sách sản phẩm…" />
        ) : products.length ? (
          <div className="table-scroll">
            <table className="data-table staff-table staff-table-wide">
              <thead>
                <tr>
                  <th style={{ width: 68 }}>Ảnh</th>
                  <th style={{ width: "30%" }}>Tên sản phẩm</th>
                  <th style={{ width: "16%" }}>Danh mục</th>
                  <th style={{ width: "18%" }}>Gian hàng / Seller</th>
                  <th style={{ width: "14%" }}>{tab === "Regular" ? "Khoảng giá" : "Hình thức"}</th>
                  <th style={{ width: "14%" }}>Trạng thái</th>
                  <th className="staff-end" style={{ width: 100 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr
                    key={p.productId}
                    className="clickable-row"
                    onClick={() => openModerate(p)}
                    title="Nhấn để xem chi tiết & kiểm duyệt sản phẩm"
                  >
                    <td>
                      <ThumbnailBox
                        src={resolveImageUrl(p.primaryImageUrl ?? null)}
                        alt={p.name}
                        size={48}
                      />
                    </td>
                    <td>
                      <strong style={{ display: "block" }}>
                        <TruncatedText text={p.name} label="Tên sản phẩm" maxWidth={180} />
                      </strong>
                      {p.brand && <div className="staff-sub">{p.brand}</div>}
                    </td>
                    <td>
                      <TruncatedText text={p.categoryName || "—"} label="Danh mục" maxWidth={130} />
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/staff/sellers/${p.sellerId}`}
                        className="staff-link"
                        title="Bấm để xem hồ sơ gian hàng người bán"
                      >
                        <Icon name="store" size={13} />
                        <code className="mono">{p.sellerId.slice(0, 8)}…</code>
                      </Link>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {tab === "Regular" ? (
                        p.minPrice != null || p.maxPrice != null
                          ? `${formatPrice(p.minPrice)} ~ ${formatPrice(p.maxPrice)}`
                          : "—"
                      ) : (
                        <Badge tone="indigo">Đấu giá</Badge>
                      )}
                    </td>
                    <td>
                      <Badge tone={statusTone(p.status, p.statusReason)}>{statusLabel(p.status, p.statusReason)}</Badge>
                      {p.statusReason && (
                        <div className="staff-sub">{p.statusReason}</div>
                      )}
                    </td>
                    <td className="staff-end" onClick={(e) => e.stopPropagation()}>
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
                ? "Đang tải danh sách sản phẩm…"
                : resource.error
                  ? "Không thể tải danh sách sản phẩm"
                  : `Không có ${tab === "Regular" ? "sản phẩm thường" : "sản phẩm đấu giá"} nào phù hợp`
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
            itemLabel="sản phẩm"
          />
        )}
      </Card>

      {/* Moderate Action & Product Detail Modal */}
      {selectedProduct && (
        <Modal
          open
          size="md"
          panelClassName="staff-dialog"
          title="Chi tiết & Kiểm duyệt sản phẩm"
          busy={busy}
          onClose={() => setSelectedProduct(null)}
          footer={
            <>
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
                form="product-moderation-decision"
                className={`button ${action === "REJECT" || action === "SUSPEND" ? "button-danger" : "button-primary"}`}
                disabled={busy}
              >
                {busy ? "Đang xử lý…" : `Xác nhận: ${action === "APPROVE" ? "Duyệt" : action === "REJECT" ? "Từ chối" : action === "SUSPEND" ? "Đình chỉ" : "Mở khóa"}`}
              </button>
            </>
          }
        >
          <p className="staff-dialog-meta">
            Mã sản phẩm: <code className="mono">{selectedProduct.productId}</code>
          </p>

          {selectedProduct.primaryImageUrl && (
            <div className="staff-hero-image">
              <ThumbnailBox
                src={resolveImageUrl(selectedProduct.primaryImageUrl)}
                alt={selectedProduct.name}
                size={160}
              />
            </div>
          )}

          <div className="staff-facts">
            <div className="info-row">
              <span>Tên sản phẩm</span>
              <strong>{selectedProduct.name}</strong>
            </div>

            <div className="info-row staff-wrap">
              <span>Gian hàng sở hữu (Shop)</span>
              <div className="staff-inline">
                <code className="mono staff-code">{selectedProduct.sellerId}</code>
                <Link
                  href={`/staff/sellers/${selectedProduct.sellerId}`}
                  className="button button-secondary button-small"
                  target="_blank"
                >
                  <Icon name="store" size={13} /> Xem gian hàng
                </Link>
              </div>
            </div>

            <div className="info-row">
              <span>Hình thức bán</span>
              <Badge tone={selectedProduct.saleType?.toUpperCase() === "AUCTION" ? "indigo" : "slate"}>
                {selectedProduct.saleType?.toUpperCase() === "AUCTION" ? "Sản phẩm đấu giá" : "Sản phẩm thường"}
              </Badge>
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

            {selectedProduct.saleType?.toUpperCase() !== "AUCTION" && (
              <div className="info-row">
                <span>Khoảng giá bán</span>
                <strong>
                  {selectedProduct.minPrice != null || selectedProduct.maxPrice != null
                    ? `${formatPrice(selectedProduct.minPrice)} ~ ${formatPrice(selectedProduct.maxPrice)}`
                    : "—"}
                </strong>
              </div>
            )}

            <div className="info-row">
              <span>Ngày đăng tải</span>
              <span className="tabular-nums">{formatDate(selectedProduct.createdAt)}</span>
            </div>

            <div className="info-row">
              <span>Trạng thái hiện tại</span>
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

          {error && (
            <Notice tone="danger" role="alert">
              {error.message}
              {error.traceId && <small> (Trace: {error.traceId})</small>}
            </Notice>
          )}
          {success && <Notice tone="success" role="status">{success}</Notice>}

          {/* Quyết định kiểm duyệt của Staff */}
          <form id="product-moderation-decision" onSubmit={handleModerateSubmit} className="staff-form staff-section">
            <h3>Thao tác kiểm duyệt</h3>

            <div className="staff-radios">
              <label className="staff-check">
                <input
                  type="radio"
                  name="modAction"
                  checked={action === "APPROVE"}
                  onChange={() => setAction("APPROVE")}
                  disabled={busy}
                />
                <span>Phê duyệt (Duyệt cho phép bán/đấu giá)</span>
              </label>

              <label className="staff-check">
                <input
                  type="radio"
                  name="modAction"
                  checked={action === "REJECT"}
                  onChange={() => setAction("REJECT")}
                  disabled={busy}
                />
                <span>Từ chối duyệt</span>
              </label>

              <label className="staff-check">
                <input
                  type="radio"
                  name="modAction"
                  checked={action === "SUSPEND"}
                  onChange={() => setAction("SUSPEND")}
                  disabled={busy}
                />
                <span>Tạm đình chỉ / Khóa vi phạm</span>
              </label>

              <label className="staff-check">
                <input
                  type="radio"
                  name="modAction"
                  checked={action === "UNLOCK"}
                  onChange={() => setAction("UNLOCK")}
                  disabled={busy}
                />
                <span>Mở khóa</span>
              </label>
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
    </div>
  );
}

"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, ButtonLink, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { catalogService } from "../catalog/services/catalog.service";
import { sellerCatalogService } from "./services/catalog.service";

function auctionStatusBadge(status?: string): { label: string; tone: "green" | "amber" | "slate" | "red" } {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
      return { label: "Đã duyệt / Sẵn sàng tạo phiên", tone: "green" };
    case "PENDINGAPPROVAL":
    case "PENDING_APPROVAL":
      return { label: "Đang chờ Staff duyệt", tone: "amber" };
    case "DRAFT":
      return { label: "Bản nháp", tone: "slate" };
    case "INACTIVE":
    case "REJECTED":
      return { label: "Bị từ chối / Tạm dừng", tone: "red" };
    default:
      return { label: status || "Chưa xác định", tone: "slate" };
  }
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "long", timeStyle: "short" }).format(date)
    : "—";
}

export function SellerAuctionProductDetailScreen() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ? String(params.id) : "";

  const [submitting, setSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState(false);

  const resource = useApiResource(
    id ? `seller-auction-product-detail:${id}` : null,
    (signal) => catalogService.getAuctionProductDetail(id, signal).then((res) => res.data),
  );

  const product = resource.data;
  const statusKey = (product?.status ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  const isApproved = statusKey === "ACTIVE";
  const isDraft = statusKey === "DRAFT";
  const isPending = statusKey === "PENDINGAPPROVAL";
  const isInactive = statusKey === "INACTIVE";
  const canDelete = Boolean(product) && !["BANNED", "INAUCTION", "AUCTIONED"].includes(statusKey);

  const handleSendForApproval = async () => {
    if (!id || submitting) return;
    setSubmitting(true);
    setActionError("");
    setActionMessage("");
    try {
      await sellerCatalogService.changeStatus(id, "PENDING_APPROVAL");
      setActionMessage("Đã gửi sản phẩm để Staff kiểm duyệt thành công.");
      resource.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gửi kiểm duyệt thất bại.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLockProduct = async () => {
    if (!id || submitting) return;
    if (!window.confirm(`Khóa (tạm ngừng) sản phẩm đấu giá "${product?.name ?? id}"?`)) return;
    setSubmitting(true);
    setActionError("");
    setActionMessage("");
    try {
      await sellerCatalogService.changeStatus(id, "INACTIVE");
      setActionMessage("Đã khóa sản phẩm đấu giá.");
      resource.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không khóa được sản phẩm đấu giá.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!id || submitting) return;
    if (!window.confirm(`Xóa sản phẩm đấu giá "${product?.name ?? id}"? Thao tác sẽ ẩn sản phẩm khỏi sàn.`)) return;
    setSubmitting(true);
    setActionError("");
    setActionMessage("");
    try {
      await sellerCatalogService.deleteProduct(id);
      router.replace(ROUTES.seller.auctionProducts);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không xóa được sản phẩm đấu giá.");
      setSubmitting(false);
    }
  };

  const handleCopySku = () => {
    if (!product?.skuCode) return;
    navigator.clipboard.writeText(product.skuCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!id) {
    return <NoData title="Mã sản phẩm không hợp lệ" />;
  }

  return (
    <>
      <PageHeading
        overline="Kênh người bán · Sản phẩm đấu giá"
        title={product?.name || "Chi tiết sản phẩm đấu giá"}
        description={
          product?.categoryName
            ? `Danh mục: ${product.categoryName}${product.brand ? ` · Thương hiệu: ${product.brand}` : ""}`
            : "Chi tiết sản phẩm dành cho đấu giá"
        }
        action={
          <div className="action-row">
            <ButtonLink href={ROUTES.seller.auctionProducts} variant="secondary">
              ← Danh sách sản phẩm đấu giá
            </ButtonLink>
            {isApproved && (
              <>
                <ButtonLink href={`${ROUTES.seller.newAuction}?productId=${encodeURIComponent(id)}`}>
                  <Icon name="plus" size={16} /> Tạo phiên đấu giá
                </ButtonLink>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={submitting}
                  onClick={() => void handleLockProduct()}
                >
                  Khóa sản phẩm
                </button>
              </>
            )}
            {isInactive && (
              <button
                type="button"
                className="button button-primary"
                disabled={submitting}
                onClick={() => void handleSendForApproval()}
              >
                Gửi duyệt mở bán lại
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                className="button button-secondary"
                style={{ color: "var(--red-dark)", borderColor: "#fecaca" }}
                disabled={submitting}
                onClick={() => void handleDeleteProduct()}
              >
                Xóa sản phẩm
              </button>
            )}
          </div>
        }
      />

      {resource.error && (
        <ErrorState
          title="Không tải được chi tiết sản phẩm đấu giá"
          cause={resource.error}
          onRetry={resource.reload}
        />
      )}

      {resource.loading && !product && <LoadingState label="Đang tải chi tiết sản phẩm…" />}

      {actionMessage && <p className="form-success" role="status">{actionMessage}</p>}
      {actionError && <p className="notice" role="alert">{actionError}</p>}

      {product && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Banner hành động nổi bật khi đã duyệt */}
          {isApproved && (
            <Card className="card-pad" style={{ background: "var(--surface-success, #ecfdf5)", borderColor: "#a7f3d0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
                <div>
                  <h3 style={{ margin: "0 0 4px", color: "#065f46", fontSize: 18 }}>
                    ✓ Sản phẩm đã được Staff phê duyệt thành công!
                  </h3>
                  <p style={{ margin: 0, color: "#047857", fontSize: 14 }}>
                    Sản phẩm này đã đủ điều kiện để mở phiên đấu giá trên sàn. Bấm nút bên cạnh để thiết lập lịch và giá cho phiên.
                  </p>
                </div>
                <ButtonLink
                  href={`${ROUTES.seller.newAuction}?productId=${encodeURIComponent(id)}`}
                  style={{ background: "#059669", color: "#fff", borderColor: "#059669" }}
                >
                  <Icon name="gavel" size={17} /> Tạo phiên đấu giá với sản phẩm này
                </ButtonLink>
              </div>
            </Card>
          )}

          {isPending && (
            <Card className="card-pad" style={{ background: "var(--surface-warning, #fffbeb)", borderColor: "#fde68a" }}>
              <h3 style={{ margin: "0 0 4px", color: "#92400e", fontSize: 16 }}>
                ⏳ Sản phẩm đang chờ Staff kiểm duyệt
              </h3>
              <p style={{ margin: 0, color: "#b45309", fontSize: 14 }}>
                Đội ngũ kiểm duyệt đang xem xét sản phẩm của bạn. Sau khi được duyệt, trạng thái sẽ chuyển sang &quot;Đã duyệt&quot; và nút tạo phiên sẽ được mở khóa.
              </p>
            </Card>
          )}

          {isDraft && (
            <Card className="card-pad" style={{ background: "var(--surface-muted, #f9fafb)", borderColor: "#e5e7eb" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>
                    📝 Sản phẩm đang ở trạng thái bản nháp
                  </h3>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
                    Bạn cần gửi kiểm duyệt để Staff xác nhận trước khi có thể mở phiên đấu giá.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-primary button-small"
                  onClick={handleSendForApproval}
                  disabled={submitting}
                >
                  {submitting ? "Đang gửi…" : "Gửi Staff kiểm duyệt"}
                </button>
              </div>
            </Card>
          )}

          {/* Thông tin cốt lõi & Hình ảnh */}
          <div className="split" style={{ alignItems: "flex-start" }}>
            <Card className="card-pad">
              <h2 style={{ margin: "0 0 16px", fontSize: 18 }}>Thông tin sản phẩm</h2>

              <div className="auth-fields">
                <div className="info-row">
                  <span>Trạng thái</span>
                  <Badge tone={auctionStatusBadge(product.status).tone}>
                    {auctionStatusBadge(product.status).label}
                  </Badge>
                </div>

                <div className="info-row">
                  <span>Mã SKU (hệ thống tự sinh)</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <code className="mono" style={{ fontSize: 14, fontWeight: 600, background: "var(--surface-muted, #f3f4f6)", padding: "3px 8px", borderRadius: 4 }}>
                      {product.skuCode}
                    </code>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={handleCopySku}
                      style={{ padding: "2px 8px", fontSize: 12 }}
                    >
                      {copied ? "Đã chép!" : "Sao chép"}
                    </button>
                  </div>
                </div>

                <div className="info-row">
                  <span>Danh mục</span>
                  <strong>{product.categoryName || "—"}</strong>
                </div>

                <div className="info-row">
                  <span>Thương hiệu</span>
                  <strong>{product.brand || "—"}</strong>
                </div>

                <div className="info-row">
                  <span>Khối lượng vận chuyển</span>
                  <strong>{product.weightGrams ? `${product.weightGrams.toLocaleString("vi-VN")} g` : "—"}</strong>
                </div>

                {(product.lengthCm || product.widthCm || product.heightCm) && (
                  <div className="info-row">
                    <span>Kích thước kiện (D x R x C)</span>
                    <strong>{`${product.lengthCm ?? 0} x ${product.widthCm ?? 0} x ${product.heightCm ?? 0} cm`}</strong>
                  </div>
                )}

                <div className="info-row">
                  <span>Ngày tạo</span>
                  <span className="tabular-nums">{formatDate(product.createdAt)}</span>
                </div>

                {product.publishedAt && (
                  <div className="info-row">
                    <span>Ngày xuất bản</span>
                    <span className="tabular-nums">{formatDate(product.publishedAt)}</span>
                  </div>
                )}
              </div>

              {product.description && (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ fontSize: 15, margin: "0 0 8px" }}>Mô tả sản phẩm</h3>
                  <div style={{ whiteSpace: "pre-wrap", color: "var(--foreground)", lineHeight: 1.6, fontSize: 14, background: "var(--surface-muted, #f9fafb)", padding: 12, borderRadius: 6 }}>
                    {product.description}
                  </div>
                </div>
              )}

              {product.specifications && product.specifications.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ fontSize: 15, margin: "0 0 8px" }}>Thông số kỹ thuật</h3>
                  <table className="data-table" style={{ fontSize: 13 }}>
                    <tbody>
                      {product.specifications.map((spec, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600, width: "35%" }}>{spec.name}</td>
                          <td>{spec.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Thư viện hình ảnh */}
            <Card className="card-pad">
              <h2 style={{ margin: "0 0 16px", fontSize: 18 }}>Hình ảnh sản phẩm</h2>
              {product.images && product.images.length > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12 }}>
                  {product.images.map((img) => (
                    <div
                      key={img.id}
                      style={{
                        position: "relative",
                        aspectRatio: "1",
                        borderRadius: 8,
                        overflow: "hidden",
                        border: "1px solid var(--border)",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.altText || product.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                      {img.sortOrder === 0 && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: 4,
                            left: 4,
                            background: "rgba(0,0,0,0.7)",
                            color: "#fff",
                            fontSize: 10,
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          Ảnh chính
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontStyle: "italic" }}>Chưa có hình ảnh nào được tải lên.</p>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

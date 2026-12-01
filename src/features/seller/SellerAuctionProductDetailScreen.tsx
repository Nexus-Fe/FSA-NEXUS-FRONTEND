"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, ButtonLink, Card, NoData, PageHeading } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { catalogService } from "../catalog/services/catalog.service";
import { sellerCatalogService } from "./services/catalog.service";
import "./seller-portal.css";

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
  const [confirmAction, setConfirmAction] = useState<null | "lock" | "delete">(null);
  const [confirmError, setConfirmError] = useState<unknown>(null);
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

  const handleLockProduct = () => {
    if (!id || submitting) return;
    setConfirmError(null);
    setConfirmAction("lock");
  };

  const handleDeleteProduct = () => {
    if (!id || submitting) return;
    setConfirmError(null);
    setConfirmAction("delete");
  };

  const runConfirmedAction = async () => {
    if (!id || !confirmAction || submitting) return;
    setSubmitting(true);
    setConfirmError(null);
    setActionError("");
    setActionMessage("");
    try {
      if (confirmAction === "lock") {
        await sellerCatalogService.changeStatus(id, "INACTIVE");
        setConfirmAction(null);
        setActionMessage("Đã khóa sản phẩm đấu giá.");
        resource.reload();
      } else {
        await sellerCatalogService.deleteProduct(id);
        setConfirmAction(null);
        router.replace(ROUTES.seller.auctionProducts);
      }
    } catch (err) {
      setConfirmError(err);
    } finally {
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

      {actionMessage && <Notice tone="success" role="status">{actionMessage}</Notice>}
      {actionError && <Notice tone="danger" role="alert">{actionError}</Notice>}

      {product && (
        <div className="seller-ap-stack">
          {/* Banner hành động nổi bật khi đã duyệt */}
          {isApproved && (
            <Notice as="div" tone="success" className="seller-ap-banner">
              <div>
                <h3>Sản phẩm đã được Staff phê duyệt thành công!</h3>
                <p>
                  Sản phẩm này đã đủ điều kiện để mở phiên đấu giá trên sàn. Bấm nút bên cạnh để thiết lập lịch và giá cho phiên.
                </p>
              </div>
              <ButtonLink href={`${ROUTES.seller.newAuction}?productId=${encodeURIComponent(id)}`} variant="secondary">
                <Icon name="gavel" size={17} /> Tạo phiên đấu giá với sản phẩm này
              </ButtonLink>
            </Notice>
          )}

          {isPending && (
            <Notice as="div" tone="warning" className="seller-ap-banner">
              <div>
                <h3>Sản phẩm đang chờ Staff kiểm duyệt</h3>
                <p>
                  Đội ngũ kiểm duyệt đang xem xét sản phẩm của bạn. Sau khi được duyệt, trạng thái sẽ chuyển sang &quot;Đã duyệt&quot; và nút tạo phiên sẽ được mở khóa.
                </p>
              </div>
            </Notice>
          )}

          {isDraft && (
            <Notice as="div" tone="info" className="seller-ap-banner">
              <div>
                <h3>Sản phẩm đang ở trạng thái bản nháp</h3>
                <p>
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
            </Notice>
          )}

          {/* Thông tin cốt lõi & Hình ảnh */}
          <div className="split seller-ap-split">
            <Card className="card-pad">
              <h2>Thông tin sản phẩm</h2>

              <div className="auth-fields">
                <div className="info-row">
                  <span>Trạng thái</span>
                  <Badge tone={auctionStatusBadge(product.status).tone}>
                    {auctionStatusBadge(product.status).label}
                  </Badge>
                </div>

                <div className="info-row">
                  <span>Mã SKU (hệ thống tự sinh)</span>
                  <div className="seller-ap-sku">
                    <code className="mono seller-ap-code">
                      {product.skuCode}
                    </code>
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={handleCopySku}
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
                <div className="seller-ap-section">
                  <h3>Mô tả sản phẩm</h3>
                  <div className="seller-ap-description">
                    {product.description}
                  </div>
                </div>
              )}

              {product.specifications && product.specifications.length > 0 && (
                <div className="seller-ap-section">
                  <h3>Thông số kỹ thuật</h3>
                  <div className="table-scroll">
                    <table className="data-table seller-ap-specs">
                      <tbody>
                        {product.specifications.map((spec, idx) => (
                          <tr key={idx}>
                            <td>{spec.name}</td>
                            <td>{spec.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </Card>

            {/* Thư viện hình ảnh */}
            <Card className="card-pad">
              <h2>Hình ảnh sản phẩm</h2>
              {product.images && product.images.length > 0 ? (
                <div className="seller-ap-gallery">
                  {product.images.map((img) => (
                    <div key={img.id} className="seller-ap-photo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.altText || product.name}
                      />
                      {img.sortOrder === 0 && <span>Ảnh chính</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="seller-ap-muted">Chưa có hình ảnh nào được tải lên.</p>
              )}
            </Card>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === "delete" ? "Xóa sản phẩm đấu giá?" : "Khóa sản phẩm đấu giá?"}
        confirmLabel={confirmAction === "delete" ? "Xóa sản phẩm" : "Khóa sản phẩm"}
        tone={confirmAction === "delete" ? "danger" : "default"}
        busy={submitting}
        error={confirmError}
        onConfirm={() => void runConfirmedAction()}
        onClose={() => { if (!submitting) setConfirmAction(null); }}
      >
        <p>
          {confirmAction === "delete"
            ? `Xóa sản phẩm đấu giá "${product?.name ?? id}"? Thao tác sẽ ẩn sản phẩm khỏi sàn.`
            : `Khóa (tạm ngừng) sản phẩm đấu giá "${product?.name ?? id}"?`}
        </p>
      </ConfirmDialog>
    </>
  );
}

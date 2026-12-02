"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Card } from "@/components/ui/Primitives";
import { Icon } from "@/components/ui/Icon";
import type { CatalogProductDetail } from "@/features/catalog/services/catalog.service";
import type { SellerAuctionPreflight } from "./services/auction.service";
import "@/features/fulfillment/components/shipping-tracking.css";
import "./seller-auction.css";

type Props = {
  preflight: SellerAuctionPreflight | null;
  preflightLoading: boolean;
  fallbackSellerScore?: number;
  productId: string;
  product: CatalogProductDetail | null;
  productLoading: boolean;
  productIsOwned: boolean;
  selectedSkuId: string;
};

type CheckItem = {
  label: string;
  ok: boolean;
  detail: string;
};

function productStatusLabel(status?: string | null): string {
  const normalized = (status ?? "").toUpperCase();
  if (normalized === "ACTIVE") return "Đã duyệt (Đang hoạt động)";
  if (normalized === "DRAFT") return "Bản nháp (Chưa gửi duyệt)";
  if (normalized === "PENDINGAPPROVAL" || normalized === "PENDING_APPROVAL") return "Chờ duyệt";
  if (normalized === "REJECTED") return "Bị từ chối duyệt";
  if (normalized === "INAUCTION" || normalized === "IN_AUCTION") return "Đang trong phiên đấu giá khác";
  if (normalized === "AUCTIONED") return "Đã đấu giá xong";
  if (normalized === "BANNED") return "Bị khóa vĩnh viễn";
  if (normalized === "INACTIVE") return "Tạm ẩn / Ngừng hoạt động";
  return status || "Không xác định";
}

function reputationReasonLabel(reason?: string | null): string | null {
  if (!reason) return null;
  const code = reason.toUpperCase();
  if (code === "REPUTATION_TOO_LOW") return "Điểm uy tín Seller chưa đạt mức tối thiểu.";
  if (code === "SELLER_NOT_APPROVED") return "Hồ sơ gian hàng Seller chưa được duyệt.";
  if (code === "ACCOUNT_RESTRICTED") return "Tài khoản Seller đang bị hạn chế quyền tạo đấu giá.";
  if (code === "ACCOUNT_BANNED") return "Tài khoản đang bị khóa.";
  if (code === "ACCOUNT_INACTIVE") return "Tài khoản chưa kích hoạt.";
  return reason;
}

export function AuctionCreatePreflightStepper({
  preflight,
  preflightLoading,
  fallbackSellerScore,
  productId,
  product,
  productLoading,
  productIsOwned,
  selectedSkuId,
}: Props) {
  const [openNode, setOpenNode] = useState<"reputation" | "product" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openNode) return;
    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenNode(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenNode(null);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openNode]);

  const sellerScore = preflight?.sellerScore ?? fallbackSellerScore;
  const minReputation = preflight?.minReputationToCreate ?? 50;
  const missingPoints = preflight?.missingReputationPoints ?? (sellerScore !== undefined ? Math.max(0, minReputation - sellerScore) : 0);
  const reputationReady = preflight
    ? preflight.isReputationEligible
    : sellerScore !== undefined && sellerScore >= minReputation;
  const reputationState: "neutral" | "done" | "warning" = preflightLoading && sellerScore === undefined
    ? "neutral"
    : reputationReady
      ? "done"
      : "warning";

  const productChecks = useMemo<CheckItem[]>(() => {
    if (!product) return [];
    const statusUpper = (product.status ?? "").toUpperCase();
    const isApprovedActive = statusUpper === "ACTIVE";
    const isAuctionType = (product.saleType ?? "").toUpperCase() === "AUCTION";
    const hasDescription = Boolean(product.description && product.description.trim().length > 0);
    const activeImages = (product.images ?? []).filter((img) => img.isActive !== false);
    const hasImages = activeImages.length > 0;
    const activeVariants = (product.variants ?? []).filter((variant) => (variant.status ?? "").toUpperCase() === "ACTIVE");
    const hasActiveSku = activeVariants.length > 0;
    const hasSelectedSku = Boolean(selectedSkuId && activeVariants.some((variant) => variant.variantId === selectedSkuId));

    return [
      {
        label: "Trạng thái duyệt sản phẩm",
        ok: isApprovedActive,
        detail: isApprovedActive ? "Đã được duyệt và sẵn sàng mở phiên." : `Hiện tại: ${productStatusLabel(product.status)} (cần được duyệt sang trạng thái Đang hoạt động).`,
      },
      {
        label: "Loại sản phẩm đấu giá",
        ok: isAuctionType,
        detail: isAuctionType ? "Đúng loại sản phẩm dành cho đấu giá." : "Sản phẩm chưa được đăng ký theo loại Đấu giá (Auction).",
      },
      {
        label: "Quyền sở hữu gian hàng",
        ok: productIsOwned,
        detail: productIsOwned ? "Thuộc gian hàng của bạn." : "Sản phẩm không thuộc gian hàng của bạn hoặc chưa hoạt động.",
      },
      {
        label: "Mô tả sản phẩm",
        ok: hasDescription,
        detail: hasDescription ? "Đã có mô tả chi tiết." : "Thiếu mô tả sản phẩm.",
      },
      {
        label: "Hình ảnh sản phẩm",
        ok: hasImages,
        detail: hasImages ? `Có ${activeImages.length} ảnh đang hiển thị.` : "Thiếu hình ảnh sản phẩm đang hoạt động.",
      },
      {
        label: "Biến thể / SKU khả dụng",
        ok: hasActiveSku && hasSelectedSku,
        detail: hasActiveSku
          ? hasSelectedSku ? "SKU đang hoạt động và sẵn sàng." : "Chưa chọn SKU đang hoạt động."
          : "Chưa có biến thể / SKU nào ở trạng thái hoạt động.",
      },
    ];
  }, [product, productIsOwned, selectedSkuId]);

  const missingProductItems = productChecks.filter((item) => !item.ok);
  const productState: "neutral" | "done" | "warning" = !productId || productLoading
    ? "neutral"
    : product && missingProductItems.length === 0
      ? "done"
      : "warning";

  const overallBadge = reputationState === "done" && productState === "done"
    ? { tone: "green" as const, label: "Đủ điều kiện tạo phiên" }
    : reputationState === "warning" || productState === "warning"
      ? { tone: "amber" as const, label: "Cần bổ sung điều kiện" }
      : { tone: undefined, label: "Chọn sản phẩm để kiểm tra" };

  return (
    <div ref={containerRef}>
      <Card className="shipment-stepper-card auction-preflight-card">
        <div className="shipment-stepper-head">
          <h2 className="shipment-stepper-title">
            <Icon name="gavel" size={18} />
            Kiểm tra điều kiện tạo đấu giá
          </h2>
          <Badge tone={overallBadge.tone}>{overallBadge.label}</Badge>
        </div>

        <ol className="shipment-stepper auction-preflight-stepper" aria-label="Kiểm tra điều kiện tạo phiên đấu giá">
          <li className={`shipment-step auction-preflight-step is-${reputationState}`}>
            <button
              type="button"
              className="auction-preflight-trigger"
              aria-expanded={openNode === "reputation"}
              onClick={() => setOpenNode((current) => (current === "reputation" ? null : "reputation"))}
            >
              <span className="shipment-step-icon">
                <Icon name={reputationState === "done" ? "check" : reputationState === "warning" ? "alertTriangle" : "award"} size={18} />
              </span>
              <span className="shipment-step-label">Uy tín Seller</span>
              <span className="auction-preflight-hint">
                {reputationState === "neutral"
                  ? "Đang kiểm tra…"
                  : reputationState === "done"
                    ? `${sellerScore ?? minReputation}/${minReputation} điểm · Đạt`
                    : `${sellerScore ?? 0}/${minReputation} điểm · Bấm xem`}
              </span>
            </button>

            {openNode === "reputation" && (
              <div className="auction-preflight-popover" role="dialog" aria-label="Chi tiết uy tín Seller">
                <div className="auction-preflight-popover-head">
                  <strong>Điều kiện uy tín Seller</strong>
                  <Badge tone={reputationState === "done" ? "green" : reputationState === "warning" ? "amber" : undefined}>
                    {reputationState === "done" ? "Đủ điều kiện" : reputationState === "warning" ? "Chưa đủ" : "Đang tải"}
                  </Badge>
                </div>
                <dl className="auction-preflight-kv">
                  <div>
                    <dt>Uy tín hiện tại</dt>
                    <dd><strong>{sellerScore !== undefined ? `${sellerScore} điểm` : "Đang tải…"}</strong></dd>
                  </div>
                  <div>
                    <dt>Uy tín tối thiểu để tạo đấu giá</dt>
                    <dd><strong>{minReputation} điểm</strong></dd>
                  </div>
                  <div>
                    <dt>Còn thiếu</dt>
                    <dd>
                      <strong className={missingPoints > 0 ? "text-warning" : "text-ok"}>
                        {missingPoints > 0 ? `${missingPoints} điểm nữa để đủ điều kiện` : "0 điểm (Đã đạt ngưỡng)"}
                      </strong>
                    </dd>
                  </div>
                </dl>
                {preflight?.reputationFailureReason && (
                  <p className="auction-preflight-reason">{reputationReasonLabel(preflight.reputationFailureReason)}</p>
                )}
              </div>
            )}
          </li>

          <li className={`shipment-step auction-preflight-step is-${productState}`}>
            <button
              type="button"
              className="auction-preflight-trigger"
              aria-expanded={openNode === "product"}
              onClick={() => setOpenNode((current) => (current === "product" ? null : "product"))}
            >
              <span className="shipment-step-icon">
                <Icon name={productState === "done" ? "check" : productState === "warning" ? "alertTriangle" : "package"} size={18} />
              </span>
              <span className="shipment-step-label">Tình trạng sản phẩm</span>
              <span className="auction-preflight-hint">
                {!productId
                  ? "Chưa chọn sản phẩm · Bấm xem"
                  : productLoading
                    ? "Đang kiểm tra…"
                    : productState === "done"
                      ? "Đủ điều kiện mở phiên"
                      : `Còn ${missingProductItems.length} vấn đề · Bấm xem`}
              </span>
            </button>

            {openNode === "product" && (
              <div className="auction-preflight-popover" role="dialog" aria-label="Chi tiết tình trạng sản phẩm">
                <div className="auction-preflight-popover-head">
                  <strong>Điều kiện sản phẩm đấu giá</strong>
                  <Badge tone={productState === "done" ? "green" : productState === "warning" ? "amber" : undefined}>
                    {productState === "done" ? "Sẵn sàng" : productState === "warning" ? "Chưa đạt" : "Chưa chọn"}
                  </Badge>
                </div>

                {!productId ? (
                  <p className="auction-preflight-empty">
                    Vui lòng chọn một sản phẩm bên dưới để kiểm tra trạng thái duyệt, mô tả, hình ảnh và điều kiện tham gia đấu giá.
                  </p>
                ) : productLoading || !product ? (
                  <p className="auction-preflight-empty">Đang tải thông tin sản phẩm…</p>
                ) : (
                  <>
                    <dl className="auction-preflight-kv">
                      <div>
                        <dt>Sản phẩm</dt>
                        <dd><strong>{product.name}</strong></dd>
                      </div>
                      <div>
                        <dt>Trạng thái hiện tại</dt>
                        <dd><strong>{productStatusLabel(product.status)}</strong></dd>
                      </div>
                    </dl>

                    <ul className="auction-preflight-checklist">
                      {productChecks.map((check) => (
                        <li key={check.label} className={check.ok ? "is-pass" : "is-fail"}>
                          <Icon name={check.ok ? "check" : "alertTriangle"} size={14} />
                          <div>
                            <strong>{check.label}</strong>
                            <span>{check.detail}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </li>
        </ol>
      </Card>
    </div>
  );
}

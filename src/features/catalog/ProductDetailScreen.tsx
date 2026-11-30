"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { BackendImage } from "@/components/ui/BackendImage";
import { Badge, Card, PageHeading, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/States";
import { SkeletonPage } from "@/components/ui/Skeletons";
import { ROUTES } from "@/constants/routes";
import { commerceService } from "@/features/commerce";
import { ApiError, api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatMoney, resolveImageUrl } from "@/lib/presentation";
import type { ProductSpecification } from "./types/product-specification";
import { ProductFeedback } from "./ProductFeedback";
import { describeError, formatError } from "@/lib/errors/error-messages";

type ProductImage = {
  url: string;
  altText?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  variantId?: string | null;
};

type ProductVariant = {
  variantId: string;
  skuCode: string;
  name: string;
  price: number | null;
  status: string;
  isActive: boolean;
  attributes?: Array<{ attrName: string; attrValue: string }>;
  primaryImageUrl?: string | null;
  images?: ProductImage[];
  totalQuantity?: number;
  availableQuantity?: number;
};

type ProductDetail = {
  productId: string;
  sellerId?: string | null;
  name: string;
  description?: string | null;
  brand?: string | null;
  saleType?: string;
  status?: string;
  specifications?: ProductSpecification[] | null;
  category?: { categoryId: string; name: string } | null;
  variants: ProductVariant[];
  images: ProductImage[];
  rating?: { avgRating: number | null; reviewCount: number } | null;
  totalQuantity?: number;
  availableQuantity?: number;
};

type SellerProfile = {
  shopName: string;
  logoUrl?: string | null;
  ratingAvg?: number;
  totalProducts?: number;
};

type RelatedProduct = {
  productId: string;
  name: string;
  status: string;
  saleType: string;
  minPrice: number | null;
  primaryImageUrl: string | null;
  totalQuantity?: number;
  availableQuantity?: number;
};

type InventoryLookupPayload =
  | { availableQuantity?: number; totalQuantity?: number }
  | Array<{ availableQuantity?: number; totalQuantity?: number }>;

function extractAvailableQuantity(payload: InventoryLookupPayload | null | undefined): number | undefined {
  if (!payload) return undefined;
  if (Array.isArray(payload)) {
    const valid = payload.filter((item) => typeof item?.availableQuantity === "number");
    if (valid.length === 0) return undefined;
    return valid.reduce((sum, item) => sum + (item.availableQuantity ?? 0), 0);
  }
  return typeof payload.availableQuantity === "number" ? payload.availableQuantity : undefined;
}

type RelatedPage = {
  items: RelatedProduct[];
  pagination?: { hasNextPage: boolean };
};

function activeImages(images: ProductImage[] | undefined): ProductImage[] {
  return (Array.isArray(images) ? images : [])
    .filter((image) => image && typeof image.url === "string" && image.url.trim() && image.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

function uniqueImages(images: ProductImage[]): ProductImage[] {
  return images.filter((image, index) => images.findIndex((candidate) => candidate.url === image.url) === index);
}

function purchasableVariant(variant: ProductVariant): boolean {
  // Catalog uses isActive for the default SKU; purchasability follows status and price.
  return variant.status?.toUpperCase() === "ACTIVE" &&
    typeof variant.price === "number" && Number.isFinite(variant.price) && variant.price > 0;
}

function normalizedAttributeName(name: string): string {
  return name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function variantAttribute(variant: ProductVariant, kind: "color" | "size"): string {
  const names = kind === "color" ? ["color", "colour", "mau", "mau sac"] : ["size", "kich co"];
  return variant.attributes?.find((attribute) =>
    names.includes(normalizedAttributeName(attribute.attrName ?? "")),
  )?.attrValue?.trim() ?? "";
}

function normalizeProduct(value: ProductDetail): ProductDetail {
  if (!value || typeof value.productId !== "string" || typeof value.name !== "string") {
    throw new Error("Dữ liệu sản phẩm không hợp lệ. Vui lòng tải lại trang.");
  }
  return {
    ...value,
    images: activeImages(value.images),
    variants: (Array.isArray(value.variants) ? value.variants : [])
      .filter((variant) => variant && typeof variant.variantId === "string")
      .map((variant) => ({ ...variant, images: activeImages(variant.images) })),
  };
}

const specificationLabels: Record<string, string> = {
  ram: "RAM", storage: "Bộ nhớ", chipset: "Chipset", material: "Chất liệu",
  color: "Màu sắc", size: "Kích cỡ", capacity: "Dung tích", power: "Công suất",
  weight: "Trọng lượng", pages: "Số trang", publisher: "Nhà xuất bản", language: "Ngôn ngữ",
};

function readSpecifications(value: ProductSpecification[] | null | undefined): { entries: Array<[string, string]>; text: string } {
  return {
    entries: (value ?? []).map(({ name, value: item }) => [specificationLabels[name.toLowerCase()] ?? name, item]),
    text: "",
  };
}

export function ProductDetailScreen() {
  const params = useParams<{ id: string }>();
  const id = String(params.id ?? "");
  const router = useRouter();
  const { user } = useSession();
  const productResource = useApiResource(id ? `/api/v1/products/${id}` : null, async (signal) =>
    normalizeProduct(unwrap(await api.get<ApiResponse<ProductDetail> | ProductDetail>(
      `/api/v1/products/${encodeURIComponent(id)}`, { signal },
    ))),
  );
  const product = productResource.data;
  const sellerKey = product?.sellerId ? `/api/v1/sellers/${encodeURIComponent(product.sellerId)}` : null;
  const sellerResource = useApiResource(sellerKey, async (signal) => {
    if (!sellerKey) throw new Error("Thiếu mã gian hàng.");
    return unwrap(await api.get<ApiResponse<SellerProfile> | SellerProfile>(sellerKey, { signal }));
  });
  const shopMoreKey = product?.sellerId
    ? `/api/v1/products/search?saleType=REGULAR&status=ACTIVE&sellerId=${encodeURIComponent(product.sellerId)}&page=1&pageSize=6`
    : null;
  const shopMoreResource = useApiResource(shopMoreKey, async (signal) => {
    if (!shopMoreKey) return [];
    const response = unwrap(await api.get<ApiResponse<RelatedPage> | RelatedPage>(shopMoreKey, { signal }));
    if (!Array.isArray(response?.items)) return [];
    return response.items.filter(
      (item) =>
        item &&
        item.status?.toUpperCase() === "ACTIVE" &&
        item.saleType?.toUpperCase() === "REGULAR" &&
        typeof item.minPrice === "number" &&
        item.minPrice > 0,
    );
  });
  const relatedKey = product?.category?.categoryId
    ? `/api/v1/products/search?saleType=REGULAR&minPrice=1&categoryId=${encodeURIComponent(product.category.categoryId)}`
    : null;
  const relatedResource = useApiResource(relatedKey, async (signal) => {
    if (!relatedKey) throw new Error("Thiếu danh mục sản phẩm.");
    const matches: RelatedProduct[] = [];
    let page = 1;
    let hasNextPage = true;
    while (matches.length < 5 && hasNextPage && !signal.aborted) {
      const response = unwrap(await api.get<ApiResponse<RelatedPage> | RelatedPage>(
        `${relatedKey}&page=${page}&pageSize=20`, { signal },
      ));
      if (!Array.isArray(response?.items)) break;
      matches.push(...response.items.filter((item) => item && item.status?.toUpperCase() === "ACTIVE" &&
        item.saleType?.toUpperCase() === "REGULAR" && typeof item.minPrice === "number" && item.minPrice > 0));
      hasNextPage = response.pagination?.hasNextPage === true;
      page += 1;
    }
    return matches.slice(0, 5);
  });

  const [selectedSkuId, setSelectedSkuId] = useState("");
  const [selectionProductId, setSelectionProductId] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedImageUrl, setSelectedImageUrl] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [adding, setAdding] = useState(false);
  const [cartError, setCartError] = useState("");
  const [cartNotice, setCartNotice] = useState<{ item: string } | null>(null);

  useEffect(() => {
    if (!cartNotice) return;
    const timeout = window.setTimeout(() => setCartNotice(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [cartNotice]);

  // Pre-compute effective selected variant so we can run a fallback inventory lookup
  // if the catalog product response did not include `availableQuantity` on the variant.
  const preRegularProduct = Boolean(
    product && product.saleType?.toUpperCase() === "REGULAR" && product.status?.toUpperCase() === "ACTIVE",
  );
  const preAvailableVariants = product && preRegularProduct ? product.variants.filter(purchasableVariant) : [];
  const preColorChoice = product && selectionProductId === product.productId ? selectedColor : "";
  const preSizeChoice = product && selectionProductId === product.productId ? selectedSize : "";
  const preColors = [...new Set(preAvailableVariants.map((variant) => variantAttribute(variant, "color")).filter(Boolean))];
  const preSizes = [...new Set(preAvailableVariants.map((variant) => variantAttribute(variant, "size")).filter(Boolean))];
  const preCanChooseAttributes =
    (preColors.length > 0 || preSizes.length > 0) &&
    preAvailableVariants.every(
      (variant) => (!preColors.length || variantAttribute(variant, "color")) && (!preSizes.length || variantAttribute(variant, "size")),
    ) &&
    new Set(preAvailableVariants.map((variant) => `${variantAttribute(variant, "color")}\u0000${variantAttribute(variant, "size")}`)).size ===
      preAvailableVariants.length;
  const preMatchingVariants = preCanChooseAttributes
    ? preAvailableVariants.filter(
        (variant) =>
          (!preColorChoice || variantAttribute(variant, "color") === preColorChoice) &&
          (!preSizeChoice || variantAttribute(variant, "size") === preSizeChoice),
      )
    : preAvailableVariants;
  const preChosenVariant =
    preCanChooseAttributes && (!preColors.length || preColorChoice) && (!preSizes.length || preSizeChoice)
      ? preMatchingVariants[0]
      : undefined;
  const preEffectiveSkuId = preCanChooseAttributes
    ? preChosenVariant?.variantId ?? ""
    : preAvailableVariants.some((variant) => variant.variantId === selectedSkuId)
      ? selectedSkuId
      : preAvailableVariants.length === 1
        ? preAvailableVariants[0].variantId
        : "";
  const preSelectedVariant = product?.variants.find((variant) => variant.variantId === preEffectiveSkuId);
  const needsFallbackInventory = Boolean(
    preSelectedVariant && typeof preSelectedVariant.availableQuantity !== "number",
  );
  const fallbackInventoryKey =
    needsFallbackInventory && preSelectedVariant
      ? `/api/v1/inventories/${encodeURIComponent(preSelectedVariant.variantId)}`
      : null;
  const fallbackInventoryResource = useApiResource(fallbackInventoryKey, async (signal) => {
    if (!fallbackInventoryKey) return null;
    try {
      const payload = unwrap(
        await api.get<ApiResponse<InventoryLookupPayload> | InventoryLookupPayload>(fallbackInventoryKey, { signal }),
      );
      return extractAvailableQuantity(payload) ?? null;
    } catch {
      return null;
    }
  });

  if (!product) {
    if (productResource.loading) return <SkeletonPage variant="detail" label="Đang tải sản phẩm…" />;
    const missing = !productResource.error || (productResource.error instanceof ApiError && productResource.error.status === 404);
    return <>
      <PageHeading title="Chi tiết sản phẩm" />
      {missing
        ? <EmptyState title="Không tìm thấy sản phẩm" description="Sản phẩm có thể đã bị gỡ hoặc đường dẫn không đúng." actionLabel="Xem danh mục sản phẩm" actionHref={ROUTES.catalog.index} />
        : <ErrorState cause={productResource.error} onRetry={productResource.reload} retryLabel="Tải lại sản phẩm" />}
    </>;
  }

  const regularProduct = preRegularProduct;
  const availableVariants = preAvailableVariants;
  const colorChoice = preColorChoice;
  const sizeChoice = preSizeChoice;
  const colors = preColors;
  const sizes = preSizes;
  const canChooseAttributes = preCanChooseAttributes;
  const matchingVariants = preMatchingVariants;
  const effectiveSkuId = preEffectiveSkuId;
  const selectedVariant = preSelectedVariant;
  const variantImages = activeImages(selectedVariant?.images);
  const productImages = activeImages(product.images);
  const gallery = uniqueImages(selectedVariant
    ? [...variantImages, ...productImages.filter((image) => !image.variantId || image.variantId === selectedVariant.variantId)]
    : productImages);
  if (gallery.length === 0 && selectedVariant?.primaryImageUrl) {
    gallery.push({ url: selectedVariant.primaryImageUrl, altText: product.name });
  }
  const currentImage = gallery.find((image) => image.url === selectedImageUrl) ?? gallery[0];
  const validPrices = matchingVariants.map((variant) => variant.price).filter((price): price is number => typeof price === "number");
  const price = selectedVariant?.price ?? (validPrices.length ? Math.min(...validPrices) : null);
  const parsedQuantity = Number(quantity);
  const validQuantity = Number.isInteger(parsedQuantity) && parsedQuantity > 0;
  const selectedVariantStock = typeof selectedVariant?.availableQuantity === "number"
    ? selectedVariant.availableQuantity
    : typeof fallbackInventoryResource.data === "number"
      ? fallbackInventoryResource.data
      : selectedVariant && product.variants.length === 1 && typeof product.availableQuantity === "number"
        ? product.availableQuantity
        : undefined;
  const isSelectedOutOfStock = selectedVariantStock !== undefined && selectedVariantStock <= 0;
  const isProductOutOfStock =
    (typeof product.availableQuantity === "number" && product.availableQuantity <= 0) ||
    (availableVariants.length > 0 && availableVariants.every((variant) => typeof variant.availableQuantity === "number" && variant.availableQuantity <= 0));
  const displayStock = selectedVariant
    ? selectedVariantStock
    : typeof product.availableQuantity === "number"
      ? product.availableQuantity
      : undefined;
  const isDisplayOutOfStock = displayStock !== undefined && displayStock <= 0;
  const hasExceededStock = selectedVariantStock !== undefined && parsedQuantity > selectedVariantStock;
  const canAdd =
    regularProduct &&
    Boolean(selectedVariant && purchasableVariant(selectedVariant)) &&
    validQuantity &&
    !isSelectedOutOfStock &&
    !hasExceededStock;

  function syncQuantityForVariant(nextVariant: ProductVariant | undefined) {
    if (!nextVariant || typeof nextVariant.availableQuantity !== "number") return;
    if (nextVariant.availableQuantity <= 0) {
      setQuantity("1");
      return;
    }
    const current = Number(quantity);
    if (Number.isInteger(current) && current > nextVariant.availableQuantity) {
      setQuantity(String(nextVariant.availableQuantity));
    }
  }

  let availabilityMessage = "";
  if (!regularProduct || availableVariants.length === 0) {
    availabilityMessage = "Sản phẩm hiện chưa thể mua.";
  } else if (selectedVariant) {
    if (!purchasableVariant(selectedVariant)) {
      availabilityMessage = "Phiên bản này chưa thể mua.";
    } else if (isSelectedOutOfStock) {
      availabilityMessage = "Phiên bản này hiện đã hết hàng.";
    } else if (hasExceededStock) {
      availabilityMessage = `Số lượng chọn vượt quá số lượng trong kho (còn ${selectedVariantStock.toLocaleString("vi-VN")} sản phẩm).`;
    } else if (selectedVariantStock !== undefined) {
      availabilityMessage = `Kho của gian hàng hiện có ${selectedVariantStock.toLocaleString("vi-VN")} sản phẩm có sẵn.`;
    }
  } else if (isProductOutOfStock) {
    availabilityMessage = "Sản phẩm hiện đã hết hàng.";
  } else {
    const productStockNote = typeof product.availableQuantity === "number"
      ? `Tổng kho khả dụng: ${product.availableQuantity.toLocaleString("vi-VN")} sản phẩm có sẵn. `
      : "";
    availabilityMessage = `${productStockNote}${canChooseAttributes ? "Chọn màu sắc và kích cỡ để thêm vào giỏ." : "Chọn phiên bản để thêm vào giỏ."}`;
  }

  const reviewCount = product.rating?.reviewCount ?? 0;
  const specifications = readSpecifications(product.specifications);
  const relatedProducts = (relatedResource.data ?? []).filter((item) => item.productId !== product.productId).slice(0, 4);
  const shopMoreProducts = (shopMoreResource.data ?? []).filter((item) => item.productId !== product.productId).slice(0, 4);
  const shopProductsHref = product.sellerId ? `${ROUTES.catalog.shop(product.sellerId)}?tab=products` : "";

  async function addToCart() {
    if (!canAdd || !selectedVariant || !product) return;
    if (!user) { router.push(ROUTES.auth.login); return; }
    setAdding(true);
    setCartError("");
    setCartNotice(null);
    try {
      await commerceService.addCartItem({ skuId: selectedVariant.variantId, productId: product.productId, quantity: parsedQuantity });
      setCartNotice({ item: `${parsedQuantity} × ${selectedVariant.name || selectedVariant.skuCode || product.name}` });
    } catch (cause) {
      setCartError(cause instanceof ApiError && cause.errorCode === "INSUFFICIENT_STOCK"
        ? "Kho hiện không đủ số lượng bạn chọn. Hãy giảm số lượng và thử lại."
        : cause instanceof ApiError && cause.status >= 500
          ? "Giỏ hàng đang gặp lỗi hệ thống. Vui lòng thử lại sau."
        : formatError(describeError(cause, { operation: "write" })));
    } finally {
      setAdding(false);
    }
  }

  return <div className="product-detail-page">
    {cartNotice && <div className="product-detail-toast" role="status" aria-live="polite" aria-atomic="true">
      <span className="product-detail-toast-mark" aria-hidden="true">✓</span>
      <div className="product-detail-toast-content">
        <strong>Đã thêm vào giỏ hàng</strong>
        <p>{cartNotice.item}</p>
        <div className="action-row">
          <Link href={ROUTES.buyer.cart}>Xem giỏ hàng</Link>
          {shopProductsHref && <Link href={shopProductsHref}>Mua thêm từ gian hàng</Link>}
        </div>
      </div>
      <button type="button" className="product-detail-toast-close" aria-label="Đóng thông báo" onClick={() => setCartNotice(null)}>×</button>
    </div>}
    <nav className="product-detail-breadcrumb" aria-label="Đường dẫn">
      <Link href={ROUTES.home}>Trang chủ</Link><span aria-hidden="true">/</span>
      <Link href={ROUTES.catalog.index}>Sản phẩm</Link>
      {product.category?.categoryId && <><span aria-hidden="true">/</span><Link href={`${ROUTES.catalog.index}?categoryId=${encodeURIComponent(product.category.categoryId)}`}>{product.category.name}</Link></>}
      <span aria-hidden="true">/</span><span aria-current="page">{product.name}</span>
    </nav>

    <div className="product-detail-hero">
      <div className="product-detail-heading">
        {product.category?.name && <Badge>{product.category.name}</Badge>}
        <h1><TruncatedText text={product.name} label="Tên sản phẩm" block /></h1>
        {product.brand && <p className="product-detail-brand">Thương hiệu: {product.brand}</p>}
        <p className="product-detail-rating">
          {reviewCount > 0
            ? <>{typeof product.rating?.avgRating === "number" && <><span aria-hidden="true">★</span> {product.rating.avgRating.toFixed(1)}/5 · </>}{reviewCount} đánh giá</>
            : "Chưa có đánh giá"}
        </p>
      </div>

      <div className="product-detail-gallery">
        <div className="product-detail-image">
          <BackendImage src={resolveImageUrl(currentImage?.url ?? null)} alt={currentImage?.altText || product.name} />
        </div>
        {gallery.length > 1 && <div className="product-detail-thumbnails" aria-label="Ảnh sản phẩm">
          {gallery.map((image, index) => <button
            type="button" key={image.url} className={`product-detail-thumbnail${currentImage?.url === image.url ? " active" : ""}`}
            aria-label={`Xem ảnh sản phẩm ${index + 1}`} aria-pressed={currentImage?.url === image.url}
            onClick={() => setSelectedImageUrl(image.url)}
          ><BackendImage src={resolveImageUrl(image.url)} alt="" compact /></button>)}
        </div>}
      </div>

      <div className="product-detail-purchase">
        <p className="product-detail-price-label">{selectedVariant || price === null ? "Giá bán" : "Giá từ"}</p>
        <p className="product-detail-price">{formatMoney(price)}</p>
        <div className="product-detail-divider" />
        {canChooseAttributes ? <div className="product-detail-options">
          {colors.length > 0 && <fieldset className="product-detail-option-group"><legend>Màu sắc</legend>
            <div className="product-detail-option-list">{colors.map((color) => {
              const colorMatches = availableVariants.filter(
                (variant) =>
                  variantAttribute(variant, "color") === color &&
                  (!sizeChoice || variantAttribute(variant, "size") === sizeChoice),
              );
              const isColorOut =
                colorMatches.length > 0 &&
                colorMatches.every((variant) => typeof variant.availableQuantity === "number" && variant.availableQuantity <= 0);
              return <button key={color} type="button"
                className={`product-detail-option${colorChoice === color ? " active" : ""}${isColorOut ? " is-out-of-stock" : ""}`}
                aria-pressed={colorChoice === color}
                onClick={() => {
                  const nextColor = colorChoice === color ? "" : color;
                  setSelectionProductId(product.productId);
                  setSelectedColor(nextColor);
                  let nextSize = sizeChoice;
                  if (nextColor && sizeChoice && !availableVariants.some((variant) =>
                    variantAttribute(variant, "color") === nextColor && variantAttribute(variant, "size") === sizeChoice)) {
                    nextSize = "";
                    setSelectedSize("");
                  } else {
                    setSelectedSize(sizeChoice);
                  }
                  if ((!colors.length || nextColor) && (!sizes.length || nextSize)) {
                    const nextVariant = availableVariants.find((variant) =>
                      (!nextColor || variantAttribute(variant, "color") === nextColor) &&
                      (!nextSize || variantAttribute(variant, "size") === nextSize));
                    syncQuantityForVariant(nextVariant);
                  }
                  setSelectedImageUrl(""); setCartError("");
                }}>{color}{isColorOut ? " (Hết hàng)" : ""}</button>;
            })}</div>
          </fieldset>}
          {sizes.length > 0 && <fieldset className="product-detail-option-group"><legend>Kích cỡ</legend>
            <div className="product-detail-option-list">{sizes.map((size) => {
              const sizeMatches = availableVariants.filter(
                (variant) =>
                  variantAttribute(variant, "size") === size &&
                  (!colorChoice || variantAttribute(variant, "color") === colorChoice),
              );
              const isSizeOut =
                sizeMatches.length > 0 &&
                sizeMatches.every((variant) => typeof variant.availableQuantity === "number" && variant.availableQuantity <= 0);
              return <button key={size} type="button"
                className={`product-detail-option${sizeChoice === size ? " active" : ""}${isSizeOut ? " is-out-of-stock" : ""}`}
                aria-pressed={sizeChoice === size}
                onClick={() => {
                  const nextSize = sizeChoice === size ? "" : size;
                  setSelectionProductId(product.productId);
                  setSelectedSize(nextSize);
                  let nextColor = colorChoice;
                  if (nextSize && colorChoice && !availableVariants.some((variant) =>
                    variantAttribute(variant, "size") === nextSize && variantAttribute(variant, "color") === colorChoice)) {
                    nextColor = "";
                    setSelectedColor("");
                  } else {
                    setSelectedColor(colorChoice);
                  }
                  if ((!colors.length || nextColor) && (!sizes.length || nextSize)) {
                    const nextVariant = availableVariants.find((variant) =>
                      (!nextColor || variantAttribute(variant, "color") === nextColor) &&
                      (!nextSize || variantAttribute(variant, "size") === nextSize));
                    syncQuantityForVariant(nextVariant);
                  }
                  setSelectedImageUrl(""); setCartError("");
                }}>{size}{isSizeOut ? " (Hết hàng)" : ""}</button>;
            })}</div>
          </fieldset>}
        </div> : <label className="field-wrap" htmlFor="product-detail-variant">Phiên bản
          <select id="product-detail-variant" className="select-field" value={effectiveSkuId} onChange={(event) => {
            const nextId = event.target.value;
            setSelectedSkuId(nextId);
            syncQuantityForVariant(product.variants.find((variant) => variant.variantId === nextId));
            setSelectedImageUrl("");
            setCartError("");
          }}>
            <option value="">Chọn phiên bản</option>
        {product.variants.map((variant) => {
          const isVariantOut = typeof variant.availableQuantity === "number" && variant.availableQuantity <= 0;
          const stockLabel = isVariantOut
            ? " (Hết hàng)"
            : typeof variant.availableQuantity === "number"
              ? ` (Còn ${variant.availableQuantity.toLocaleString("vi-VN")})`
              : "";
          return <option key={variant.variantId} value={variant.variantId} disabled={!regularProduct || !purchasableVariant(variant)}>
            {variant.name || variant.skuCode} ({variant.skuCode}) · {purchasableVariant(variant) ? `${formatMoney(variant.price)}${stockLabel}` : "Chưa thể mua"}
          </option>;
        })}
          </select>
        </label>}
        {selectedVariant && <div className="product-detail-variant-facts">
          <span>Mã SKU: {selectedVariant.skuCode}</span>
          {selectedVariant.attributes?.filter((attribute) => attribute.attrName && attribute.attrValue &&
            (!canChooseAttributes || !["color", "colour", "mau", "mau sac", "size", "kich co"].includes(
              normalizedAttributeName(attribute.attrName)))).map((attribute) =>
            <span key={`${attribute.attrName}-${attribute.attrValue}`}><strong>{attribute.attrName}:</strong> {attribute.attrValue}</span>)}
        </div>}
        {availabilityMessage && (
          <p className={`product-detail-availability${isSelectedOutOfStock || (!selectedVariant && isProductOutOfStock) ? " is-out-of-stock" : ""}`} role="status">
            {availabilityMessage}
          </p>
        )}
        <div className="field-wrap">
          <label htmlFor="product-detail-quantity">Số lượng</label>
          <div className="product-detail-quantity-row">
            <div className="cart-quantity-control" style={{ width: "fit-content" }} role="group" aria-label="Chọn số lượng">
              <button
                type="button"
                disabled={adding || isSelectedOutOfStock || !validQuantity || parsedQuantity <= 1}
                aria-label="Giảm số lượng"
                onClick={() => setQuantity(String(Math.max(1, parsedQuantity - 1)))}
              >
                <span aria-hidden="true">−</span>
              </button>
              <input
                id="product-detail-quantity"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={quantity}
                disabled={adding || isSelectedOutOfStock}
                onChange={(event) => setQuantity(event.target.value)}
                aria-invalid={!validQuantity || hasExceededStock}
              />
              <button
                type="button"
                disabled={adding || isSelectedOutOfStock || (selectedVariantStock !== undefined && validQuantity && parsedQuantity >= selectedVariantStock)}
                aria-label="Tăng số lượng"
                onClick={() => setQuantity(String(validQuantity ? parsedQuantity + 1 : 1))}
              >
                <span aria-hidden="true">+</span>
              </button>
            </div>
            {displayStock !== undefined ? (
              <span className={`product-detail-stock-badge${isDisplayOutOfStock ? " is-out" : ""}`}>
                {isDisplayOutOfStock ? "Hết hàng" : `${displayStock.toLocaleString("vi-VN")} sản phẩm có sẵn`}
              </span>
            ) : fallbackInventoryResource.loading ? (
              <span className="product-detail-stock-badge">Đang kiểm tra tồn kho…</span>
            ) : null}
          </div>
        </div>
        {!validQuantity && <p className="product-detail-field-error" role="alert">Nhập số lượng nguyên lớn hơn 0.</p>}
        <div className="product-detail-actions">
          <button type="button" className="button button-primary" disabled={!canAdd || adding} onClick={() => void addToCart()}>
            {adding ? "Đang thêm…" : isSelectedOutOfStock || (!selectedVariant && isProductOutOfStock) ? "Hết hàng" : "Thêm vào giỏ"}
          </button>
          <Link className="button button-secondary" href={ROUTES.buyer.cart}>Xem giỏ hàng</Link>
          {shopProductsHref && (
            <Link className="button button-secondary" href={shopProductsHref}>
              Chọn thêm từ gian hàng
            </Link>
          )}
        </div>
        {cartError && <p className="notice" role="alert">{cartError}</p>}
      </div>
    </div>

    <div className="product-detail-content">
      <div className="product-detail-main">
      <section className="product-detail-section" aria-labelledby="product-description-title">
        <SectionHeading id="product-description-title" title="Mô tả sản phẩm" />
        <Card className="card-pad"><p className="product-detail-copy">{product.description?.trim() || "Người bán chưa cung cấp mô tả sản phẩm."}</p></Card>
      </section>
      <section className="product-detail-section" aria-labelledby="product-specifications-title">
        <SectionHeading id="product-specifications-title" title="Thông số sản phẩm" />
        <Card className="card-pad">{specifications.entries.length > 0
          ? <dl className="product-detail-specifications">{specifications.entries.map(([label, value], index) =>
            <div key={`${label}-${index}`}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          : <p className="product-detail-copy">{specifications.text || "Người bán chưa cung cấp thông số sản phẩm."}</p>}</Card>
      </section>
      <ProductFeedback productId={product.productId} canReport={Boolean(user && (user.roles?.some((role) => /^(buyer|seller)$/i.test(role)) || /^(buyer|seller)$/i.test(user.role ?? "")))} />
      </div>
      <aside className="product-detail-side" aria-label="Thông tin gian hàng">
      {product.sellerId && <section className="product-detail-section" aria-labelledby="product-seller-title">
        <SectionHeading id="product-seller-title" title="Gian hàng" />
        <Card className="card-pad product-detail-seller">
          {sellerResource.data ? <>
            {sellerResource.data.logoUrl && <div className="product-detail-seller-logo"><BackendImage src={resolveImageUrl(sellerResource.data.logoUrl)} alt={`Logo ${sellerResource.data.shopName}`} compact /></div>}
            <div style={{ minWidth: 0 }}><h3><Link href={ROUTES.catalog.shop(product.sellerId)}><TruncatedText text={sellerResource.data.shopName} label="Tên gian hàng" block /></Link></h3>
              <div className="product-detail-seller-facts">
                {typeof sellerResource.data.ratingAvg === "number" && sellerResource.data.ratingAvg > 0 && <span>★ {sellerResource.data.ratingAvg.toFixed(1)}/5</span>}
                {typeof sellerResource.data.totalProducts === "number" && sellerResource.data.totalProducts > 0 && <span>{sellerResource.data.totalProducts} sản phẩm</span>}
              </div>
              <Link className="button button-secondary button-small product-detail-shop-link" href={shopProductsHref || ROUTES.catalog.shop(product.sellerId)}>Chọn thêm sản phẩm của gian hàng</Link>
            </div>
          </> : <div>
            <p role={sellerResource.error ? "alert" : "status"}>{sellerResource.loading ? "Đang tải thông tin gian hàng…" : "Tên gian hàng tạm thời chưa tải được. Bạn vẫn có thể xem các sản phẩm của gian hàng."}</p>
            {sellerResource.error && <button type="button" className="button button-secondary button-small" onClick={sellerResource.reload}>Thử lại</button>}
            <Link className="button button-secondary button-small product-detail-shop-link" href={shopProductsHref || ROUTES.catalog.shop(product.sellerId)}>Xem gian hàng</Link>
          </div>}
        </Card>
      </section>}
      </aside>
      {product.sellerId && shopMoreProducts.length > 0 && (
        <section className="product-detail-section product-detail-related-section" aria-labelledby="shop-more-products-title">
          <SectionHeading
            id="shop-more-products-title"
            title={`Sản phẩm khác của ${sellerResource.data?.shopName?.trim() || "gian hàng"}`}
            hint="Chọn thêm sản phẩm từ cùng gian hàng để gộp đơn thuận tiện hơn."
            action={<Link href={shopProductsHref}>Xem toàn bộ gian hàng →</Link>}
          />
          <div className="product-detail-related">
            {shopMoreProducts.map((item) => {
              const itemOut = typeof item.availableQuantity === "number" && item.availableQuantity <= 0;
              return (
                <Link className="product-detail-related-item" href={ROUTES.catalog.product(item.productId)} key={item.productId}>
                  <div className="product-detail-related-image"><BackendImage src={resolveImageUrl(item.primaryImageUrl)} alt="" compact /></div>
                  <span><TruncatedText text={item.name} label="Sản phẩm của gian hàng" block /></span>
                  <strong>{formatMoney(item.minPrice)}{itemOut ? " · Hết hàng" : ""}</strong>
                </Link>
              );
            })}
          </div>
        </section>
      )}
      {product.category?.categoryId && <section className="product-detail-section product-detail-related-section" aria-labelledby="related-products-title">
        <SectionHeading id="related-products-title" title="Sản phẩm cùng danh mục" hint="Gợi ý từ các gian hàng trên Nexus" />
        {relatedResource.error && <p className="notice" role="alert">Không tải được sản phẩm cùng danh mục.</p>}
        {relatedProducts.length > 0 ? <div className="product-detail-related">
          {relatedProducts.map((item) => {
            const itemOut = typeof item.availableQuantity === "number" && item.availableQuantity <= 0;
            return (
              <Link className="product-detail-related-item" href={ROUTES.catalog.product(item.productId)} key={item.productId}>
                <div className="product-detail-related-image"><BackendImage src={resolveImageUrl(item.primaryImageUrl)} alt="" compact /></div>
                <span><TruncatedText text={item.name} label="Sản phẩm liên quan" block /></span>
                <strong>{formatMoney(item.minPrice)}{itemOut ? " · Hết hàng" : ""}</strong>
              </Link>
            );
          })}
        </div> : !relatedResource.error && <p className="product-detail-muted">{relatedResource.loading ? "Đang tìm sản phẩm cùng danh mục…" : "Chưa có sản phẩm cùng danh mục."}</p>}
      </section>}
    </div>
  </div>;
}

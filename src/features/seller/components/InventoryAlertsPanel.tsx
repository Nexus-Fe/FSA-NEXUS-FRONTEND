"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Primitives";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { TruncatedText } from "@/components/ui/TruncatedText";
import { CopyableId } from "@/components/ui/CopyableId";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { resolveImageUrl } from "@/lib/presentation";
import { sellerCatalogService, type SellerProductDetail } from "../services/catalog.service";
import {
  DEAD_STOCK_DAY_OPTIONS,
  asAlertList,
  parseThreshold,
  sortLowStock,
  type DeadStockAlert,
  type LowStockAlert,
} from "../inventory-alerts";

type SkuProductMeta = {
  productId: string;
  productName: string;
  variantName?: string;
  skuCode?: string;
  imageUrl?: string;
  status?: string;
};

function ThresholdEditor({ alert, onSaved }: { alert: LowStockAlert; onSaved: () => void }) {
  const [text, setText] = useState(String(alert.minStockThreshold));
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  async function save() {
    const parsed = parseThreshold(text);
    if ("error" in parsed) {
      setProblem(parsed.error);
      return;
    }
    setProblem("");
    setBusy(true);
    setFailure(null);
    try {
      await sellerCatalogService.updateThreshold(alert.skuId, parsed.value);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2200);
      onSaved();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="threshold-editor-wrap">
      <div className="threshold-input-row">
        <input
          className="field threshold-input"
          inputMode="numeric"
          aria-label="Ngưỡng cảnh báo"
          aria-invalid={Boolean(problem)}
          disabled={busy}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setProblem("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void save();
            }
          }}
        />
        <button
          type="button"
          className="threshold-save-btn"
          disabled={busy}
          onClick={() => void save()}
          title="Lưu ngưỡng cảnh báo tồn kho"
        >
          {busy ? (
            "Đang lưu…"
          ) : savedSuccess ? (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Đã lưu</span>
            </>
          ) : (
            "Lưu ngưỡng"
          )}
        </button>
      </div>
      {problem && <small className="checkout-field-error" role="alert">{problem}</small>}
      {failure != null && <ErrorState cause={failure} operation="write" />}
    </div>
  );
}

export interface InventoryAlertsPanelProps {
  products?: SellerProductDetail[] | null;
}

/** Low stock and dead stock for the seller's warehouse, with the alert threshold editable per SKU. */
export function InventoryAlertsPanel({ products }: InventoryAlertsPanelProps = {}) {
  const [days, setDays] = useState<number>(DEAD_STOCK_DAY_OPTIONS[0]);
  const [low, setLow] = useState<LowStockAlert[] | null>(null);
  const [dead, setDead] = useState<DeadStockAlert[] | null>(null);
  const [fetchedProducts, setFetchedProducts] = useState<SellerProductDetail[] | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const effectiveProducts = products ?? fetchedProducts;

  // Build lookup map by skuId (variantId) and skuCode
  const skuMap = useMemo(() => {
    const map = new Map<string, SkuProductMeta>();
    for (const product of effectiveProducts ?? []) {
      const primaryImg = product.primaryImageUrl || product.images?.find((img) => img.isActive)?.url || product.images?.[0]?.url;
      const resolvedImg = primaryImg ? (resolveImageUrl(primaryImg) ?? primaryImg) : undefined;
      for (const variant of product.variants ?? []) {
        const meta: SkuProductMeta = {
          productId: product.productId,
          productName: product.name,
          variantName: variant.name,
          skuCode: variant.skuCode,
          imageUrl: resolvedImg,
          status: product.status,
        };
        if (variant.variantId) map.set(variant.variantId, meta);
        if (variant.skuCode) map.set(variant.skuCode, meta);
      }
    }
    return map;
  }, [effectiveProducts]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const needsProducts = !products || products.length === 0;
    const productPromise = needsProducts
      ? sellerCatalogService.listAllProductDetails(controller.signal)
      : Promise.resolve(null);

    Promise.all([
      sellerCatalogService.lowStockAlerts(undefined, controller.signal),
      sellerCatalogService.deadStockAlerts(days, undefined, controller.signal),
      productPromise,
    ])
      .then(([lowRaw, deadRaw, prods]) => {
        if (!active) return;
        setFailure(null);
        setLow(sortLowStock(asAlertList<LowStockAlert>(lowRaw)));
        setDead(asAlertList<DeadStockAlert>(deadRaw));
        if (prods) {
          setFetchedProducts(prods as SellerProductDetail[]);
        }
      })
      .catch((cause) => {
        if (active && !controller.signal.aborted) setFailure(cause);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [days, reload, products]);

  return (
    <>
      <Card className="card-pad" style={{ marginBottom: 20 }}>
        <h2>Cảnh báo tồn kho</h2>
        {failure != null ? (
          <ErrorState cause={failure} operation="read" onRetry={refresh} />
        ) : low === null || dead === null ? (
          <LoadingState />
        ) : (
          <>
            <h3>Sắp hết hàng</h3>
            {low.length === 0 ? (
              <p className="muted">Không có sản phẩm nào dưới ngưỡng cảnh báo.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: 240 }}>Sản phẩm</th>
                      <th style={{ minWidth: 140 }}>Mã SKU</th>
                      <th style={{ textAlign: "center", width: 110 }}>Còn bán được</th>
                      <th style={{ textAlign: "center", width: 110 }}>Đang giữ</th>
                      <th style={{ minWidth: 190 }}>Ngưỡng cảnh báo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {low.map((item) => {
                      const info = skuMap.get(item.skuId);
                      return (
                        <tr key={`${item.skuId}:${item.warehouseId}`}>
                          <td>
                            {info ? (
                              <div className="inventory-alert-product-cell">
                                {info.imageUrl ? (
                                  <button
                                    type="button"
                                    className="inventory-alert-thumb-btn"
                                    onClick={() => setPreviewImage({ url: info.imageUrl!, title: info.productName })}
                                    title="Nhấn để phóng to ảnh"
                                    style={{ width: 36, height: 36, minWidth: 36, maxWidth: 36 }}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={info.imageUrl}
                                      alt={info.productName}
                                      className="inventory-alert-thumb-img"
                                      loading="lazy"
                                      decoding="async"
                                      style={{ width: "100%", height: "100%", maxWidth: 36, maxHeight: 36, objectFit: "cover", display: "block" }}
                                    />
                                    <span className="inventory-alert-thumb-zoom-icon" aria-hidden="true">
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="11" cy="11" r="8" />
                                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                        <line x1="11" y1="8" x2="11" y2="14" />
                                        <line x1="8" y1="11" x2="14" y2="11" />
                                      </svg>
                                    </span>
                                  </button>
                                ) : (
                                  <div
                                    className="inventory-alert-product-thumb"
                                    style={{ display: "grid", placeItems: "center", color: "var(--muted)", fontSize: "var(--text-min)", width: 36, height: 36 }}
                                  >
                                    SP
                                  </div>
                                )}
                                <div className="inventory-alert-product-meta">
                                  <strong className="inventory-alert-product-title">
                                    <TruncatedText text={info.productName} label="Tên sản phẩm" maxWidth={260} />
                                  </strong>
                                  {info.variantName && info.variantName !== info.productName && (
                                    <span className="inventory-alert-variant-name">
                                      <TruncatedText text={info.variantName} label="Phân loại / Biến thể" maxWidth={220} />
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="muted">Biến thể SKU #{item.skuId.slice(0, 8)}</span>
                            )}
                          </td>
                          <td>
                            {info?.skuCode ? (
                              <div>
                                <strong style={{ display: "block" }}>{info.skuCode}</strong>
                                {info.skuCode !== item.skuId && (
                                  <CopyableId id={item.skuId} />
                                )}
                              </div>
                            ) : (
                              <CopyableId id={item.skuId} />
                            )}
                          </td>
                          <td style={{ textAlign: "center", fontWeight: 700, color: item.availableQuantity <= 0 ? "var(--danger)" : "var(--success)" }}>
                            {item.availableQuantity}
                          </td>
                          <td style={{ textAlign: "center", fontWeight: 600, color: "var(--warning)" }}>
                            {item.reservedQuantity}
                          </td>
                          <td>
                            <ThresholdEditor alert={item} onSaved={refresh} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <h3 style={{ marginTop: 24 }}>Hàng tồn lâu không biến động</h3>
            <label className="field-wrap" style={{ maxWidth: 220, marginBottom: 12 }}>
              Không biến động trong
              <select className="field" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {DEAD_STOCK_DAY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option} ngày
                  </option>
                ))}
              </select>
            </label>
            {dead.length === 0 ? (
              <p className="muted">Không có hàng tồn lâu trong {days} ngày qua.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: 240 }}>Sản phẩm</th>
                      <th style={{ minWidth: 140 }}>Mã SKU</th>
                      <th style={{ textAlign: "center", width: 100 }}>Tồn</th>
                      <th style={{ textAlign: "center", width: 140 }}>Số ngày không biến động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dead.map((item) => {
                      const info = skuMap.get(item.skuId);
                      return (
                        <tr key={`${item.skuId}:${item.warehouseId}`}>
                          <td>
                            {info ? (
                              <div className="inventory-alert-product-cell">
                                {info.imageUrl ? (
                                  <button
                                    type="button"
                                    className="inventory-alert-thumb-btn"
                                    onClick={() => setPreviewImage({ url: info.imageUrl!, title: info.productName })}
                                    title="Nhấn để phóng to ảnh"
                                    style={{ width: 36, height: 36, minWidth: 36, maxWidth: 36 }}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={info.imageUrl}
                                      alt={info.productName}
                                      className="inventory-alert-thumb-img"
                                      loading="lazy"
                                      decoding="async"
                                      style={{ width: "100%", height: "100%", maxWidth: 36, maxHeight: 36, objectFit: "cover", display: "block" }}
                                    />
                                    <span className="inventory-alert-thumb-zoom-icon" aria-hidden="true">
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="11" cy="11" r="8" />
                                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                        <line x1="11" y1="8" x2="11" y2="14" />
                                        <line x1="8" y1="11" x2="14" y2="11" />
                                      </svg>
                                    </span>
                                  </button>
                                ) : (
                                  <div
                                    className="inventory-alert-product-thumb"
                                    style={{ display: "grid", placeItems: "center", color: "var(--muted)", fontSize: "var(--text-min)", width: 36, height: 36 }}
                                  >
                                    SP
                                  </div>
                                )}
                                <div className="inventory-alert-product-meta">
                                  <strong className="inventory-alert-product-title">
                                    <TruncatedText text={info.productName} label="Tên sản phẩm" maxWidth={260} />
                                  </strong>
                                  {info.variantName && info.variantName !== info.productName && (
                                    <span className="inventory-alert-variant-name">
                                      <TruncatedText text={info.variantName} label="Phân loại / Biến thể" maxWidth={220} />
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="muted">Biến thể SKU #{item.skuId.slice(0, 8)}</span>
                            )}
                          </td>
                          <td>
                            {info?.skuCode ? (
                              <div>
                                <strong style={{ display: "block" }}>{info.skuCode}</strong>
                                {info.skuCode !== item.skuId && (
                                  <CopyableId id={item.skuId} />
                                )}
                              </div>
                            ) : (
                              <CopyableId id={item.skuId} />
                            )}
                          </td>
                          <td style={{ textAlign: "center", fontWeight: 700 }}>{item.totalQuantity}</td>
                          <td style={{ textAlign: "center", fontWeight: 600, color: "var(--warning)" }}>{item.daysWithoutMovement} ngày</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>

      {previewImage && (
        <ImageLightbox
          images={[previewImage.url]}
          title={previewImage.title}
          onClose={() => setPreviewImage(null)}
        />
      )}
    </>
  );
}

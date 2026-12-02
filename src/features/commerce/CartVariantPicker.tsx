"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  sharedVariantDimensions,
  variantCombinationKey,
  variantDimensionKey,
  variantValues,
  type VariantAttribute,
} from "@/features/catalog/variant-matrix";
import { formatMoney } from "@/lib/presentation";

export type CartProductVariant = {
  variantId: string;
  name?: string;
  skuCode?: string;
  price?: number | null;
  status?: string;
  isActive?: boolean;
  primaryImageUrl?: string | null;
  images?: Array<{ url: string; isActive?: boolean }>;
  attributes?: VariantAttribute[];
  availableQuantity?: number;
};

type Props = {
  variants: CartProductVariant[];
  currentSkuId: string;
  disabled?: boolean;
  onConfirm: (newSkuId: string) => void;
};

function isVariantActive(variant: CartProductVariant): boolean {
  if (variant.isActive === false) return false;
  if (variant.status && variant.status.toUpperCase() !== "ACTIVE") return false;
  return true;
}

function variantSummary(variant: CartProductVariant | undefined, fallbackId: string): string {
  if (!variant) return fallbackId;
  const attrs = (variant.attributes ?? [])
    .map((entry) => entry.attrValue?.trim())
    .filter(Boolean);
  if (attrs.length > 0) return attrs.join(" · ");
  return variant.name || variant.skuCode || fallbackId;
}

export function CartVariantPicker({ variants, currentSkuId, disabled = false, onConfirm }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectableVariants = useMemo(() => {
    const active = variants.filter(isVariantActive);
    return active.length > 0 ? active : variants;
  }, [variants]);

  const currentVariant = useMemo(
    () => variants.find((entry) => entry.variantId === currentSkuId),
    [variants, currentSkuId],
  );

  const dimensions = useMemo(
    () => sharedVariantDimensions(selectableVariants),
    [selectableVariants],
  );

  const [selectedAttrs, setSelectedAttrs] = useState<Record<string, string>>({});
  const [draftVariantId, setDraftVariantId] = useState<string>(currentSkuId);

  const variantByCombo = useMemo(() => {
    const map = new Map<string, CartProductVariant>();
    for (const variant of selectableVariants) {
      if (variant.attributes?.length) {
        map.set(variantCombinationKey(variant.attributes), variant);
      }
    }
    return map;
  }, [selectableVariants]);

  function openPopover() {
    if (disabled) return;
    const nextAttrs: Record<string, string> = {};
    for (const dim of dimensions) {
      const dimKey = variantDimensionKey(dim.name);
      const fromCurrent = currentVariant ? variantValues(currentVariant, dimKey)[0] : undefined;
      nextAttrs[dimKey] = fromCurrent ?? dim.values[0] ?? "";
    }
    setSelectedAttrs(nextAttrs);
    setDraftVariantId(currentSkuId);
    setOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const resolvedVariant = useMemo(() => {
    if (dimensions.length > 0) {
      const attrs: VariantAttribute[] = dimensions.map((dim) => ({
        attrName: dim.name,
        attrValue: selectedAttrs[variantDimensionKey(dim.name)] ?? "",
      }));
      if (attrs.some((entry) => !entry.attrValue)) return undefined;
      return variantByCombo.get(variantCombinationKey(attrs));
    }
    return selectableVariants.find((entry) => entry.variantId === draftVariantId);
  }, [dimensions, selectedAttrs, variantByCombo, selectableVariants, draftVariantId]);

  function isOptionAvailable(dimName: string, value: string): boolean {
    const targetKey = variantDimensionKey(dimName);
    return selectableVariants.some((variant) => {
      if (!isVariantActive(variant)) return false;
      const values = variantValues(variant, targetKey);
      if (!values.includes(value)) return false;
      return dimensions.every((otherDim) => {
        const otherKey = variantDimensionKey(otherDim.name);
        if (otherKey === targetKey) return true;
        const chosen = selectedAttrs[otherKey];
        if (!chosen) return true;
        return variantValues(variant, otherKey).includes(chosen);
      });
    });
  }

  function handleSelectAttribute(dimName: string, value: string) {
    const targetKey = variantDimensionKey(dimName);
    const nextAttrs = { ...selectedAttrs, [targetKey]: value };
    const comboKey = variantCombinationKey(
      dimensions.map((dim) => ({
        attrName: dim.name,
        attrValue: nextAttrs[variantDimensionKey(dim.name)] ?? "",
      })),
    );
    if (variantByCombo.has(comboKey)) {
      setSelectedAttrs(nextAttrs);
      return;
    }
    // Fall back to the first active variant carrying the newly clicked attribute value.
    const fallback = selectableVariants.find((variant) =>
      variantValues(variant, targetKey).includes(value),
    );
    if (fallback) {
      const aligned: Record<string, string> = {};
      for (const dim of dimensions) {
        const key = variantDimensionKey(dim.name);
        aligned[key] = variantValues(fallback, key)[0] ?? "";
      }
      setSelectedAttrs(aligned);
    } else {
      setSelectedAttrs(nextAttrs);
    }
  }

  function handleConfirm() {
    if (!resolvedVariant || resolvedVariant.variantId === currentSkuId) {
      setOpen(false);
      return;
    }
    setOpen(false);
    onConfirm(resolvedVariant.variantId);
  }

  return (
    <div className="cart-variant-picker" ref={rootRef}>
      <button
        type="button"
        className="cart-variant-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={openPopover}
      >
        <span className="cart-variant-trigger-label">Phân loại:</span>
        <strong className="cart-variant-trigger-value">{variantSummary(currentVariant, currentSkuId)}</strong>
        <span className={`cart-variant-chevron${open ? " is-open" : ""}`} aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="cart-variant-popover" role="dialog" aria-label="Chọn phân loại sản phẩm">
          {dimensions.length > 0 ? (
            <div className="cart-variant-groups">
              {dimensions.map((dim) => {
                const dimKey = variantDimensionKey(dim.name);
                const activeValue = selectedAttrs[dimKey] ?? "";
                return (
                  <div className="cart-variant-group" key={dimKey}>
                    <span className="cart-variant-group-label">{dim.name}</span>
                    <div className="cart-variant-pills">
                      {dim.values.map((value) => {
                        const selected = activeValue === value;
                        const available = isOptionAvailable(dim.name, value);
                        return (
                          <button
                            key={value}
                            type="button"
                            className={`cart-variant-pill${selected ? " is-selected" : ""}${!available ? " is-muted" : ""}`}
                            aria-pressed={selected}
                            onClick={() => handleSelectAttribute(dim.name, value)}
                          >
                            {value}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="cart-variant-group">
              <span className="cart-variant-group-label">Phiên bản</span>
              <div className="cart-variant-pills">
                {selectableVariants.map((entry) => {
                  const selected = draftVariantId === entry.variantId;
                  return (
                    <button
                      key={entry.variantId}
                      type="button"
                      className={`cart-variant-pill${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() => setDraftVariantId(entry.variantId)}
                    >
                      {entry.name ?? entry.skuCode ?? entry.variantId}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="cart-variant-meta">
            {resolvedVariant ? (
              <>
                <span>SKU: <code>{resolvedVariant.skuCode ?? resolvedVariant.variantId.slice(0, 8)}</code></span>
                {typeof resolvedVariant.price === "number" && (
                  <strong>{formatMoney(resolvedVariant.price)}</strong>
                )}
              </>
            ) : (
              <span className="cart-variant-unavailable">Tổ hợp thuộc tính này hiện không khả dụng.</span>
            )}
          </div>

          <div className="cart-variant-actions">
            <button type="button" className="button button-secondary button-small" onClick={() => setOpen(false)}>
              Trở lại
            </button>
            <button
              type="button"
              className="button button-primary button-small"
              disabled={!resolvedVariant || resolvedVariant.variantId === currentSkuId || !isVariantActive(resolvedVariant)}
              onClick={handleConfirm}
            >
              Xác nhận
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Notice } from "@/components/ui/Notice";
import {
  generateVariantCombinations,
  sharedVariantDimensions,
  variantCombinationKey,
  variantDimensionKey,
  type VariantAttribute,
} from "@/features/catalog/variant-matrix";

export type SellerVariantDraft = {
  id: string;
  variantId?: string;
  skuCode: string;
  name: string;
  price: string;
  weightGrams: string;
  currency: string;
  isActive: boolean;
  hasOrder?: boolean;
  attributes: VariantAttribute[];
};

const presets = ["Màu sắc", "Kích cỡ", "Chất liệu", "Dung lượng"];
const maxSkus = 10;
const previewLimit = 100;

function readValues(input: string): string[] {
  const values = new Map<string, string>();
  for (const part of input.split(/[,;\n]/)) {
    const value = part.trim();
    if (value && !values.has(value.toLowerCase())) values.set(value.toLowerCase(), value);
  }
  return [...values.values()];
}

function draftKey(draft: SellerVariantDraft): string {
  return variantCombinationKey(draft.attributes.filter(({ attrName, attrValue }) => attrName.trim() && attrValue.trim()));
}

export function SellerVariantMatrix({ variants, onApply, onDirtyChange }: {
  variants: SellerVariantDraft[];
  onApply: (variants: SellerVariantDraft[]) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [inputs, setInputs] = useState(() => sharedVariantDimensions(variants)
    .map(({ name, values }) => ({ name, input: values.join(", ") })));
  const [disabled, setDisabled] = useState(() => {
    const dimensions = sharedVariantDimensions(variants);
    const count = dimensions.reduce((total, dimension) => total * dimension.values.length, 1);
    if (count > previewLimit) return new Set<string>();
    const existing = new Set(variants.map(draftKey));
    return new Set(generateVariantCombinations(dimensions).map(variantCombinationKey).filter((key) => !existing.has(key)));
  });
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [bulkPrice, setBulkPrice] = useState("");
  const dimensions = inputs.map(({ name, input }) => ({ name: name.trim(), values: readValues(input) }));
  const keys = dimensions.map(({ name }) => variantDimensionKey(name));
  const total = dimensions.length ? dimensions.reduce((count, { values }) => count * values.length, 1) : 0;
  const invalid = keys.some((key) => !key) || new Set(keys).size !== keys.length;
  const combinations = !invalid && total <= previewLimit ? generateVariantCombinations(dimensions) : [];
  const existing = new Map<string, SellerVariantDraft[]>();
  for (const variant of variants) {
    const key = draftKey(variant);
    existing.set(key, [...(existing.get(key) ?? []), variant]);
  }
  const rows = combinations.map((attributes) => {
    const key = variantCombinationKey(attributes);
    const matches = existing.get(key);
    return { attributes, key, saved: matches?.length === 1 ? matches[0] : undefined, duplicate: (matches?.length ?? 0) > 1 };
  });
  const matched = new Set(rows.flatMap(({ saved }) => saved ? [saved.id] : []));
  const retained = variants.filter((variant) => !matched.has(variant.id) &&
    (variant.variantId || (!variant.id.startsWith("matrix-") && variant.attributes.some(({ attrValue }) => attrValue.trim()))));
  const enabledRows = rows.filter(({ key, saved, duplicate }) => !duplicate && (saved?.variantId || !disabled.has(key)));
  const enabledCount = enabledRows.length + retained.length;
  const issue = invalid ? "Mỗi thuộc tính cần một tên riêng."
    : total > previewLimit ? "Bảng xem trước hỗ trợ tối đa 100 tổ hợp. Hãy bớt giá trị trước khi tạo."
      : enabledCount > maxSkus ? "Tối đa 10 SKU. Hãy bỏ chọn các tổ hợp chưa bán."
        : dimensions.length && total === 0 ? "Nhập ít nhất một giá trị cho mỗi thuộc tính." : "";

  function applyMatrix() {
    const next = [...retained, ...enabledRows.map(({ key, attributes, saved }) =>
      saved ? { ...saved, price: prices[key] ?? saved.price } : {
        id: `matrix-${key}`,
        skuCode: "",
        name: attributes.map(({ attrValue }) => attrValue).join(" - "),
        price: prices[key] ?? variants[0]?.price ?? "",
        weightGrams: "",
        currency: "VND",
        isActive: false,
        attributes,
      })];
    const defaultId = next.find(({ isActive }) => isActive)?.id ?? next[0]?.id;
    onApply(next.map((variant) => ({ ...variant, isActive: variant.id === defaultId })));
    setPrices({});
    onDirtyChange(false);
  }

  return (
    <div className="seller-variant-stack">
      <div className="seller-section-head">
        <div>
          <h3>Thuộc tính dùng chung</h3>
          <p>Nhập giá trị cách nhau bằng dấu phẩy. Mỗi tổ hợp được bật sẽ có SKU riêng.</p>
        </div>
        <div className="product-detail-option-list">
          {presets.map((name) => (
            <button key={name} type="button" className="button button-secondary button-small"
              disabled={inputs.length >= 4 || keys.includes(variantDimensionKey(name))}
              onClick={() => { setInputs([...inputs, { name, input: "" }]); onDirtyChange(true); }}>{name}</button>
          ))}
          <button type="button" className="button button-secondary button-small" disabled={inputs.length >= 4}
            onClick={() => { setInputs([...inputs, { name: "", input: "" }]); onDirtyChange(true); }}>Thêm thuộc tính</button>
        </div>
      </div>
      {inputs.map((field, index) => (
        <div className="seller-attr-row" key={index}>
          <input className="field" aria-label={`Tên thuộc tính ${index + 1}`} placeholder="Tên thuộc tính"
            maxLength={100} value={field.name}
            onChange={(event) => { setInputs(inputs.map((row, i) => i === index ? { ...row, name: event.target.value } : row)); onDirtyChange(true); }} />
          <input className="field" aria-label={`Giá trị ${field.name || index + 1}`} placeholder="Ví dụ: Trắng, Đen"
            value={field.input}
            onChange={(event) => { setInputs(inputs.map((row, i) => i === index ? { ...row, input: event.target.value } : row)); onDirtyChange(true); }} />
          <button type="button" className="button button-secondary button-small"
            onClick={() => { const next = inputs.filter((_, i) => i !== index); setInputs(next); onDirtyChange(next.length > 0); }}>Bỏ thuộc tính</button>
        </div>
      ))}
      {issue && <Notice tone="warning" role="status">{issue}</Notice>}
      {rows.length > 0 && <>
        <label className="field-wrap">Giá chung (₫)
          <input className="field" type="number" min="1" value={bulkPrice} onChange={(event) => setBulkPrice(event.target.value)} />
        </label>
        <button type="button" className="button button-secondary button-small" disabled={!(Number(bulkPrice) > 0)}
          onClick={() => { setPrices((current) => ({ ...current, ...Object.fromEntries(enabledRows.map(({ key }) => [key, bulkPrice])) })); onDirtyChange(true); }}>Áp dụng giá cho tổ hợp đang bán</button>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Bán</th>{dimensions.map(({ name }) => <th key={name}>{name}</th>)}<th>Giá bán (₫)</th><th>SKU</th></tr></thead>
            <tbody>{rows.map(({ key, attributes, saved, duplicate }) => {
              const checked = !duplicate && (Boolean(saved?.variantId) || !disabled.has(key));
              const label = attributes.map(({ attrValue }) => attrValue).join(" · ");
              return <tr key={key}>
                <td><input type="checkbox" checked={checked} disabled={duplicate || Boolean(saved?.variantId)} aria-label={`Bán ${label}`}
                  onChange={() => { setDisabled((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; }); onDirtyChange(true); }} /></td>
                {attributes.map(({ attrName, attrValue }) => <td key={attrName}>{attrValue}</td>)}
                <td><input type="number" min="1" className="field" aria-label={`Giá bán ${label}`} disabled={!checked}
                  value={prices[key] ?? saved?.price ?? variants[0]?.price ?? ""}
                  onChange={(event) => { setPrices({ ...prices, [key]: event.target.value }); onDirtyChange(true); }} /></td>
                <td>{duplicate ? "Có nhiều SKU trùng tổ hợp" : saved?.variantId ? saved.skuCode : checked ? "SKU mới" : "Bỏ qua"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {retained.length > 0 && <p className="status-note">Giữ {retained.length} SKU ngoài bảng. Xem và chỉnh các SKU đó trong phần chi tiết bên dưới.</p>}
        <div className="seller-section-head">
          <strong>{enabledCount}/10 SKU sau khi áp dụng</strong>
          <button type="button" className="button button-primary" disabled={Boolean(issue) || enabledCount < 1}
            onClick={applyMatrix}>Dùng các tổ hợp này</button>
        </div>
      </>}
    </div>
  );
}

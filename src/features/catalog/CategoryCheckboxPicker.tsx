"use client";

import { useMemo } from "react";
import { buildCategoryTree, toggleCategory, type CategoryBranch } from "./category-selection";
import type { Category } from "./categories";
import "./category-checkbox-picker.css";

export function CategoryCheckboxPicker({ categories, value, onChange }: {
  categories: Category[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);
  const selected = new Set(value);
  function renderBranch(branch: CategoryBranch, ancestors: string[]) {
    const checked = branch.ids.every(id => selected.has(id));
    const partial = !checked && branch.ids.some(id => selected.has(id));
    return <li key={branch.category.id}>
      <label className="category-checkbox-item">
        <input
          type="checkbox"
          checked={checked}
          ref={input => { if (input) input.indeterminate = partial; }}
          onChange={() => onChange(toggleCategory(value, branch, ancestors))}
        />
        {branch.category.name}
      </label>
      {branch.children.length > 0 && <ul>{branch.children.map(child => renderBranch(child, [...ancestors, branch.category.id]))}</ul>}
    </li>;
  }

  return <details className="category-checkbox-picker">
    <summary>{value.length ? `Danh mục sản phẩm (${value.length})` : "Tất cả danh mục"}</summary>
    {tree.length ? <ul aria-label="Danh mục sản phẩm">{tree.map(branch => renderBranch(branch, []))}</ul> : <p>Chưa có danh mục để chọn.</p>}
  </details>;
}

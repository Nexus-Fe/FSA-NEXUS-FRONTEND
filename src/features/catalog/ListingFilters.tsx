"use client";

import { useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Card } from "@/components/ui/Primitives";

export function ListingFilterForm({ title, activeFilterCount, hasDraftFilter, filterError, onApply, onClear, children }: {
  title: string;
  activeFilterCount: number;
  hasDraftFilter: boolean;
  filterError?: string;
  onApply: () => void;
  onClear: () => void;
  children: ReactNode;
}) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const formId = useId();
  return (
    <Card className="card-pad catalog-filters">
      <div className="catalog-filters-heading-row">
        <h2 className="catalog-filters-heading">{title}</h2>
        {activeFilterCount > 0 && <span className="catalog-filters-badge">{activeFilterCount}</span>}
      </div>
      <button
        type="button"
        className="catalog-filters-toggle"
        aria-expanded={mobileExpanded}
        aria-controls={formId}
        onClick={() => setMobileExpanded((prev) => !prev)}
      >
        <span className="catalog-filters-toggle-label">
          <span>{title}</span>
          {activeFilterCount > 0 && <span className="catalog-filters-badge">{activeFilterCount}</span>}
        </span>
        <span className={`catalog-filters-chevron${mobileExpanded ? " is-open" : ""}`} aria-hidden="true">
          <Icon name="chevronDown" size={16} />
        </span>
      </button>
      <form
        id={formId}
        className={`catalog-filters-form${mobileExpanded ? " is-open" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          onApply();
        }}
      >
        <div className="catalog-filters-fields">
          {children}
          {filterError && <p className="notice" role="alert">{filterError}</p>}
        </div>
        <div className="catalog-filters-actions">
          <button className="button button-primary" type="submit">
            <Icon name="search" size={15} />
            Áp dụng lọc
          </button>
          <button className="button button-secondary" type="button" disabled={!hasDraftFilter} onClick={onClear}>
            Xóa lọc
          </button>
        </div>
      </form>
    </Card>
  );
}

export function ListingKeywordField({ value, onChange, placeholder }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const id = useId();
  return (
    <div className="field-wrap">
      <label htmlFor={id}>Từ khóa tìm kiếm</label>
      <div className="catalog-search-input-wrap">
        <span className="catalog-search-input-icon" aria-hidden="true">
          <Icon name="search" size={15} />
        </span>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          type="search"
          className="field"
          placeholder={placeholder}
          maxLength={100}
        />
        {value && (
          <button
            type="button"
            className="catalog-search-clear"
            aria-label="Xóa từ khóa lọc"
            onClick={() => onChange("")}
          >
            <Icon name="xCircle" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export function ListingPriceFields({ minPrice, maxPrice, setMinPrice, setMaxPrice }: {
  minPrice: string;
  maxPrice: string;
  setMinPrice: (value: string) => void;
  setMaxPrice: (value: string) => void;
}) {
  const minId = useId();
  const maxId = useId();
  return (
    <div className="catalog-price-fields">
      <label className="field-wrap" htmlFor={minId}>
        Giá từ
        <input
          id={minId}
          className="field"
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          placeholder="₫"
        />
      </label>
      <label className="field-wrap" htmlFor={maxId}>
        Giá đến
        <input
          id={maxId}
          className="field"
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="₫"
        />
      </label>
    </div>
  );
}

export function listingPriceError(minPrice: string, maxPrice: string): string {
  const invalid = (value: string) => value && (!Number.isSafeInteger(Number(value)) || Number(value) < 0);
  if (invalid(minPrice) || invalid(maxPrice) || (minPrice && maxPrice && Number(minPrice) > Number(maxPrice))) {
    return "Khoảng giá phải là số nguyên không âm và giá thấp nhất không vượt giá cao nhất.";
  }
  return "";
}

export function ListingFilterChips({ chips, onClear }: {
  chips: Array<{ key: string; label: string; onClear: () => void }>;
  onClear: () => void;
}) {
  if (!chips.length) return null;
  return (
    <div className="catalog-active-filters" aria-label="Bộ lọc đang áp dụng">
      {chips.map((chip) => (
        <button key={chip.key} type="button" className="catalog-active-chip" onClick={chip.onClear} title="Nhấn để bỏ điều kiện lọc này">
          <span>{chip.label}</span>
          <span aria-hidden="true">×</span>
        </button>
      ))}
      {chips.length > 1 && (
        <button type="button" className="catalog-active-clear" onClick={onClear}>Xóa tất cả</button>
      )}
    </div>
  );
}

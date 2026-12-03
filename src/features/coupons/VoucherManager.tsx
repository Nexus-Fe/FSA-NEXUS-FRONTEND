"use client";

import { useState, type FormEvent } from "react";
import { AdminPagination, Badge, Card, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { RowActionsMenu } from "@/components/ui/RowActionsMenu";
import { useToast } from "@/components/ui/Toast";
import { DataState, ErrorState } from "@/components/ui/States";
import { FeatureUnavailable, useFeature } from "@/lib/features/FeatureProvider";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateVN, toVnDatetimeLocalValue, vnDatetimeLocalToIso } from "@/lib/date-time";
import { formatMoney } from "@/lib/presentation";
import { sellerCatalogService } from "@/features/seller/services/catalog.service";
import { discountService, type CreateDiscountInput, type DiscountScopeType, type DiscountStatus, type DiscountSummary, type DiscountType } from "./services/discount.service";
import { validateVoucherForm } from "./voucher-outcome";
import "./coupons.css";

const blank: CreateDiscountInput = { code: "", name: "", scopeType: "Shop", discountType: "Percentage", discountValue: 10, minOrderAmount: 0, maxDiscountAmount: null, maxUsesTotal: null, maxUsesPerUser: 1, isVisible: true, startsAt: null, endsAt: null };
const scopeName: Record<DiscountScopeType, string> = { System: "Toàn sàn", Shop: "Gian hàng", Product: "Sản phẩm" };
const statusName: Record<DiscountStatus, string> = { Draft: "Bản nháp", Active: "Đang hoạt động", Inactive: "Tạm dừng", Expired: "Hết hạn" };

const localDate = (value?: string | null) => formatDateVN(value, "Không giới hạn");
const numberOrNull = (value: string) => (value.trim() ? Number(value) : null);

type Pending = { kind: "status"; item: DiscountSummary; next: DiscountStatus } | { kind: "delete"; item: DiscountSummary } | null;

function VoucherManagerContent({ scope }: { scope: "admin" | "seller" }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [scopeType, setScopeType] = useState("");
  const [editing, setEditing] = useState<DiscountSummary | "new" | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const { showToast } = useToast();
  const resource = useApiResource(`vouchers:${scope}:${page}:${pageSize}:${search}:${status}:${scopeType}`, (signal) => discountService.list({ page, pageSize, search, status, scopeType }, signal), { keepPreviousData: true });
  const scopeOptions = Object.entries(scopeName).filter(([key]) => scope === "admin" || key !== "System");

  async function runPending() {
    if (!pending) return;
    setBusy(true);
    setFailure(null);
    try {
      if (pending.kind === "status") {
        await discountService.setStatus(pending.item.id, pending.next);
        const msgText = `Đã cập nhật trạng thái mã ${pending.item.code}.`;
        setNotice(msgText);
        showToast(msgText, "success");
      } else {
        await discountService.remove(pending.item.id);
        const msgText = `Đã xóa mã ${pending.item.code}.`;
        setNotice(msgText);
        showToast(msgText, "success");
      }
      setPending(null);
      resource.reload();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack voucher-page">
      <PageHeading title="Mã giảm giá" description={scope === "admin" ? "Quản lý ưu đãi trên toàn sàn và từng gian hàng." : "Tạo và theo dõi ưu đãi của gian hàng."} action={<button type="button" className="button button-primary" onClick={() => { setNotice(""); setEditing("new"); }}>Tạo mã giảm giá</button>} />
      {notice && <Notice tone="success" role="status">{notice}</Notice>}
      <Card className="card-pad">
        <div className="voucher-filters">
          <label>Tìm mã hoặc tên<input className="field" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Nhập từ khóa" /></label>
          <label>Phạm vi<select className="select-field" value={scopeType} onChange={(event) => { setScopeType(event.target.value); setPage(1); }}><option value="">Tất cả</option>{scopeOptions.map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
          <label>Trạng thái<select className="select-field" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">Tất cả</option>{Object.entries(statusName).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
        </div>
        <DataState loading={resource.loading} keepContentWhileLoading={Boolean(resource.data)} busy={resource.refreshing} error={resource.error} empty={!resource.data?.items.length} emptyTitle="Chưa có mã phù hợp" onRetry={resource.reload}>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Mã</th><th>Phạm vi</th><th>Giảm</th><th>Lượt dùng</th><th>Hiệu lực</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
              <tbody>
                {resource.data?.items.map((item) => {
                  const expired = item.status === "Expired";
                  const left = item.maxUsesTotal != null ? Math.max(0, item.maxUsesTotal - item.usedCount - item.reservedCount) : null;
                  return (
                    <tr key={item.id}>
                      <td><strong>{item.code}</strong><br /><span className="text-muted"><TruncatedText text={item.name} label="Tên mã giảm giá" maxWidth={240} /></span></td>
                      <td>{scopeName[item.scopeType] ?? item.scopeType}</td>
                      <td className="tabular-nums">{item.discountType === "Percentage" ? `${item.discountValue}%` : formatMoney(item.discountValue)}</td>
                      <td className="tabular-nums">{item.usedCount} dùng · {item.reservedCount} giữ{left !== null ? ` · ${left} còn` : ""}</td>
                      <td>{localDate(item.startsAt)} – {localDate(item.endsAt)}{expired && <><br /><Badge tone="red">Đã hết hạn</Badge></>}</td>
                      <td><Badge tone={item.status === "Active" ? "green" : "slate"}>{statusName[item.status] ?? item.status}</Badge></td>
                      <td>
                        <RowActionsMenu
                          ariaLabel={`Thao tác cho mã ${item.code}`}
                          primary={{ label: "Sửa", disabled: busy, onClick: () => setEditing(item) }}
                          items={[
                            ...(!expired ? [{
                              label: item.status === "Active" ? "Tạm dừng" : "Kích hoạt",
                              disabled: busy,
                              onClick: () => { setFailure(null); setPending({ kind: "status", item, next: item.status === "Active" ? "Inactive" : "Active" }); },
                            }] : []),
                            {
                              label: "Xóa",
                              danger: true,
                              dividerBefore: !expired,
                              disabled: busy,
                              onClick: () => { setFailure(null); setPending({ kind: "delete", item }); },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DataState>
        {resource.data && <AdminPagination page={page} pageSize={pageSize} totalItems={resource.data.pagination.totalCount} totalPages={resource.data.pagination.totalPages} loading={resource.loading} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} itemLabel="mã" />}
      </Card>
      {editing && <VoucherFormDialog scope={scope} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(message) => { setEditing(null); setNotice(message); showToast(message, "success"); resource.reload(); }} />}
      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === "delete" ? `Xóa mã ${pending.item.code}?` : pending?.kind === "status" ? `${pending.next === "Active" ? "Kích hoạt" : "Tạm dừng"} mã ${pending.item.code}?` : ""}
        confirmLabel={pending?.kind === "delete" ? "Xóa mã" : "Xác nhận"}
        tone={pending?.kind === "delete" ? "danger" : "default"}
        busy={busy}
        error={failure}
        onConfirm={() => void runPending()}
        onClose={() => setPending(null)}
      >
        <p>{pending?.kind === "delete" ? "Mã bị xóa không dùng được nữa. Thao tác này không hoàn tác được." : "Người mua sẽ thấy thay đổi ngay."}</p>
      </ConfirmDialog>
    </div>
  );
}

function VoucherFormDialog({ scope, item, onClose, onSaved }: { scope: "admin" | "seller"; item: DiscountSummary | null; onClose: () => void; onSaved: (message: string) => void }) {
  const editing = item !== null;
  const [form, setForm] = useState<CreateDiscountInput>(item ? { code: item.code, name: item.name, scopeType: item.scopeType, ownerSellerId: item.ownerSellerId, discountType: item.discountType, discountValue: item.discountValue, minOrderAmount: item.minOrderAmount, maxDiscountAmount: item.maxDiscountAmount, maxUsesTotal: item.maxUsesTotal, maxUsesPerUser: item.maxUsesPerUser ?? 1, isVisible: item.isVisible, startsAt: item.startsAt, endsAt: item.endsAt, scopes: item.scopes } : { ...blank });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [failure, setFailure] = useState<unknown>(null);
  const needsProductScope = form.scopeType === "Product" && !editing;
  const [productQuery, setProductQuery] = useState("");
  const ownProducts = useApiResource(needsProductScope && scope === "seller" ? "voucher-own-products" : null, async (signal) => {
    const details = await sellerCatalogService.listAllProductDetails(signal);
    return details
      .filter((detail) => detail.saleType?.toUpperCase() !== "AUCTION" && detail.status?.toUpperCase() === "ACTIVE")
      .map((detail) => {
        const activeVariantCount = detail.variants.filter((sku) => sku.isActive).length;
        return {
          id: detail.productId,
          name: detail.name,
          variantCount: activeVariantCount,
        };
      })
      .filter((product) => product.variantCount > 0);
  });

  const selectedProductIds = new Set(
    (form.scopes ?? [])
      .filter((entry) => entry.scopeRefType === "Product" && entry.scopeRefId)
      .map((entry) => entry.scopeRefId as string),
  );

  function toggleProductScope(productId: string) {
    const next = new Set(selectedProductIds);
    if (next.has(productId)) next.delete(productId);
    else next.add(productId);
    setForm({
      ...form,
      scopes: [...next].map((id) => ({ scopeRefType: "Product", scopeRefId: id })),
    });
  }

  const filteredOwnProducts = (ownProducts.data ?? []).filter((product) => {
    const q = productQuery.trim().toLowerCase();
    return !q || product.name.toLowerCase().includes(q);
  });

  async function save(event: FormEvent) {
    event.preventDefault();
    const issue = validateVoucherForm(form);
    if (issue) { setProblem(issue); return; }
    if (needsProductScope && !form.scopes?.some((entry) => entry.scopeRefId)) { setProblem("Chọn ít nhất một sản phẩm cho mã giảm giá sản phẩm."); return; }
    setProblem("");
    setFailure(null);
    setBusy(true);
    try {
      if (item) {
        await discountService.update(item.id, { name: form.name, isVisible: form.isVisible, maxUsesPerUser: form.maxUsesPerUser, maxUsesTotal: form.maxUsesTotal, endsAt: form.endsAt });
        onSaved("Đã cập nhật mã giảm giá.");
      } else {
        await discountService.create({ ...form, code: form.code.trim().toUpperCase(), ownerSellerId: scope === "seller" ? null : form.ownerSellerId });
        onSaved("Đã tạo mã giảm giá.");
      }
    } catch (cause) {
      setFailure(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={editing ? "Sửa mã giảm giá" : "Tạo mã giảm giá"} busy={busy} onClose={onClose}>
      <form onSubmit={(event) => void save(event)} className="voucher-form" noValidate>
        <label>Mã<input className="field" maxLength={50} disabled={editing || busy} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label>
        <label>Tên chương trình<input className="field" maxLength={150} disabled={busy} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
        <div className="voucher-form-grid">
          <label>Phạm vi<select className="select-field" disabled={editing || busy} value={form.scopeType} onChange={(event) => setForm({ ...form, scopeType: event.target.value as DiscountScopeType, scopes: [] })}>{Object.entries(scopeName).filter(([key]) => scope === "admin" || key !== "System").map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
          <label>Loại giảm<select className="select-field" disabled={editing || busy} value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value as DiscountType })}><option value="Percentage">Phần trăm</option><option value="FixedAmount">Số tiền</option></select></label>
        </div>
        {form.scopeType !== "System" && scope === "admin" && <label>Mã người bán (UUID)<input className="field" disabled={editing || busy} value={form.ownerSellerId ?? ""} onChange={(event) => setForm({ ...form, ownerSellerId: event.target.value })} /></label>}
        {needsProductScope && (
          <div className="voucher-product-scope">
            <label>Sản phẩm áp dụng ({selectedProductIds.size} đã chọn)</label>
            <small className="status-note">Áp dụng tự động cho tất cả các biến thể / SKU thuộc sản phẩm đã chọn.</small>
            {scope === "seller" ? (
              <>
                <input
                  className="field"
                  type="search"
                  disabled={busy || ownProducts.loading}
                  value={productQuery}
                  onChange={(event) => setProductQuery(event.target.value)}
                  placeholder={ownProducts.loading ? "Đang tải sản phẩm…" : "Tìm theo tên sản phẩm…"}
                />
                <div className="voucher-product-picker-list" role="group" aria-label="Danh sách sản phẩm áp dụng mã giảm giá">
                  {ownProducts.loading ? (
                    <p className="status-note">Đang tải danh sách sản phẩm…</p>
                  ) : filteredOwnProducts.length === 0 ? (
                    <p className="status-note">Không tìm thấy sản phẩm đang hoạt động phù hợp.</p>
                  ) : (
                    filteredOwnProducts.map((product) => (
                      <label key={product.id} className="voucher-checkbox voucher-product-option">
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={selectedProductIds.has(product.id)}
                          onChange={() => toggleProductScope(product.id)}
                        />
                        <span>
                          <strong>{product.name}</strong>
                          <small> · {product.variantCount} biến thể (áp dụng tất cả SKU)</small>
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </>
            ) : (
              <input
                className="field"
                disabled={busy}
                value={form.scopes?.[0]?.scopeRefId ?? ""}
                onChange={(event) => setForm({ ...form, scopes: event.target.value ? [{ scopeRefType: "Product", scopeRefId: event.target.value }] : [] })}
                placeholder="Mã sản phẩm (UUID)"
              />
            )}
          </div>
        )}
        <div className="voucher-form-grid">
          <label>Giá trị giảm<input className="field" type="number" min="1" max={form.discountType === "Percentage" ? 100 : undefined} disabled={editing || busy} value={form.discountValue} onChange={(event) => setForm({ ...form, discountValue: Number(event.target.value) })} /></label>
          <label>Đơn tối thiểu<input className="field" type="number" min="0" disabled={editing || busy} value={form.minOrderAmount} onChange={(event) => setForm({ ...form, minOrderAmount: Number(event.target.value) })} /></label>
        </div>
        <div className="voucher-form-grid">
          <label>Giảm tối đa<input className="field" type="number" min="0" disabled={editing || busy} value={form.maxDiscountAmount ?? ""} onChange={(event) => setForm({ ...form, maxDiscountAmount: numberOrNull(event.target.value) })} /></label>
          <label>Tổng lượt dùng<input className="field" type="number" min="1" disabled={busy} value={form.maxUsesTotal ?? ""} onChange={(event) => setForm({ ...form, maxUsesTotal: numberOrNull(event.target.value) })} /></label>
        </div>
        <div className="voucher-form-grid">
          <label>Lượt mỗi người<input className="field" type="number" min="1" disabled={busy} value={form.maxUsesPerUser} onChange={(event) => setForm({ ...form, maxUsesPerUser: Number(event.target.value) })} /></label>
          <label>Ngày kết thúc<input className="field" type="datetime-local" disabled={busy} value={toVnDatetimeLocalValue(form.endsAt)} onChange={(event) => setForm({ ...form, endsAt: vnDatetimeLocalToIso(event.target.value) })} /></label>
        </div>
        {!editing && <label>Ngày bắt đầu<input className="field" type="datetime-local" disabled={busy} value={toVnDatetimeLocalValue(form.startsAt)} onChange={(event) => setForm({ ...form, startsAt: vnDatetimeLocalToIso(event.target.value) })} /></label>}
        <label className="voucher-checkbox"><input type="checkbox" disabled={busy} checked={form.isVisible} onChange={(event) => setForm({ ...form, isVisible: event.target.checked })} />Hiển thị với người mua</label>
        {problem && <Notice tone="danger" role="alert">{problem}</Notice>}
        {failure != null && <ErrorState cause={failure} operation="write" />}
        <div className="voucher-dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Đóng</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu mã"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function VoucherManager({ scope }: { scope: "admin" | "seller" }) {
  const enabled = useFeature("vouchers");
  return enabled ? <VoucherManagerContent scope={scope} /> : <FeatureUnavailable />;
}

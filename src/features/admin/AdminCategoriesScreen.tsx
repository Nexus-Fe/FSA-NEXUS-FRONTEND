"use client";

import { useState, type FormEvent } from "react";
import { Badge, Card, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { SelectBox } from "@/components/ui/SelectBox";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { useApiResource } from "@/lib/api/use-api-resource";
import {
  adminCategoriesService,
  type AdminCategory,
  type CategoryInput,
} from "./services/admin-categories.service";
import "./admin-core.css";

type FormState = CategoryInput & { isActive: boolean };

const emptyForm: FormState = {
  name: "",
  description: "",
  parentId: null,
  sortOrder: 0,
  isActive: true,
};

export function AdminCategoriesScreen() {
  const categories = useApiResource("admin-categories", adminCategoriesService.list);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const records = categories.data ?? [];
  const categoryNames = new Map(records.map((category) => [category.categoryId, category.name]));
  const categoryToDelete = records.find((category) => category.categoryId === deleting);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setSaved("");
    setModalOpen(true);
  }

  function openEdit(category: AdminCategory) {
    setEditing(category.categoryId);
    setDeleting(null);
    setForm({
      name: category.name,
      description: category.description ?? "",
      parentId: category.parentId ?? null,
      sortOrder: category.sortOrder ?? 0,
      isActive: category.isActive ?? true,
    });
    setError("");
    setSaved("");
    setModalOpen(true);
  }

  function closeModal() {
    if (busy) return;
    setModalOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const input: CategoryInput = {
        name: form.name.trim(),
        description: form.description.trim(),
        parentId: form.parentId,
        sortOrder: form.sortOrder,
      };
      if (editing) {
        const current = records.find((category) => category.categoryId === editing);
        if (!current) throw new Error("Danh mục cần sửa không còn trong danh sách.");
        await adminCategoriesService.update(editing, {
          name: input.name,
          description: input.description,
          level: current.level ?? 1,
          sortOrder: input.sortOrder,
          isDisabled: !form.isActive,
        });
      } else {
        await adminCategoriesService.create(input);
      }
      setSaved(editing ? "Đã cập nhật danh mục thành công." : "Đã tạo danh mục mới thành công.");
      setModalOpen(false);
      setEditing(null);
      setForm(emptyForm);
      categories.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể lưu danh mục.");
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory(id: string) {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await adminCategoriesService.remove(id);
      setDeleting(null);
      if (editing === id) closeModal();
      setSaved("Đã xóa danh mục.");
      categories.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể xóa danh mục.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        overline="Quản lý sản phẩm"
        title="Danh mục sản phẩm"
        description="Quản lý cấu trúc cây danh mục và trạng thái hiển thị của các ngành hàng toàn sàn."
        action={
          <div className="admin-core-actions">
            <button
              type="button"
              className="button button-primary button-small"
              onClick={openCreate}
            >
              + Tạo danh mục
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              disabled={categories.loading}
              onClick={categories.reload}
            >
              {categories.loading ? "Đang làm mới…" : "Làm mới dữ liệu"}
            </button>
          </div>
        }
      />

      {categories.error && <ErrorState cause={categories.error} operation="read" onRetry={categories.reload} title="Không tải được danh mục" />}
      {error && !modalOpen && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      {saved && (
        <Notice tone="success" role="status">
          {saved}
        </Notice>
      )}

      <Card>
        {records.length ? (
          <div className="table-scroll">
            <table className="data-table admin-core-table admin-core-fixed">
              <thead>
                <tr>
                  <th style={{ width: "32%" }}>Tên danh mục</th>
                  <th style={{ width: "22%" }}>Danh mục cha</th>
                  <th className="admin-core-center" style={{ width: "10%" }}>Thứ tự</th>
                  <th style={{ width: "16%" }}>Trạng thái</th>
                  <th className="admin-core-end" style={{ width: "20%" }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {records.map((category) => (
                  <tr
                    key={category.categoryId}
                    className="clickable-row"
                    onClick={() => openEdit(category)}
                    title="Nhấn để chỉnh sửa danh mục này"
                  >
                    <td>
                      <strong><TruncatedText text={category.name} label="Tên danh mục" maxWidth={240} /></strong>
                      {category.description && (
                        <small className="admin-core-sub">
                          <TruncatedText text={category.description} label="Mô tả danh mục" maxWidth={260} />
                        </small>
                      )}
                    </td>
                    <td>
                      {category.parentId
                        ? (categoryNames.get(category.parentId) ?? category.parentId)
                        : "—"}
                    </td>
                    <td className="admin-core-center">{category.sortOrder ?? 0}</td>
                    <td>
                      <Badge tone={category.isActive === false ? "slate" : "green"}>
                        {category.isActive === false ? "Đã ẩn (Disabled)" : "Đang hiển thị"}
                      </Badge>
                    </td>
                    <td className="admin-core-end admin-core-nowrap">
                      <div
                        className="admin-core-row-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(category);
                          }}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          className="button button-danger button-small"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleting(category.categoryId);
                          }}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <NoData
            title={
              categories.loading
                ? "Đang tải danh mục…"
                : categories.error
                  ? "Không tải được danh mục"
                  : "Chưa có danh mục"
            }
          />
        )}
      </Card>

      {/* Modal Popup Tạo / Sửa danh mục */}
      {modalOpen && (
        <Modal
          open
          size="md"
          panelClassName="admin-core-dialog"
          title={editing ? "Chỉnh sửa danh mục" : "Tạo danh mục mới"}
          busy={busy}
          onClose={closeModal}
          footer={<>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={closeModal}
            >
              Hủy
            </button>
            <button type="submit" form="admin-category-form" className="button button-primary" disabled={busy}>
              {busy ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Tạo danh mục"}
            </button>
          </>}
        >
            <p className="admin-core-meta">
              {editing
                ? `Mã danh mục: ${editing}`
                : "Thiết lập thông tin danh mục hàng hóa mới toàn sàn."}
            </p>

            {error && (
              <Notice tone="danger" role="alert">
                {error}
              </Notice>
            )}

            <form id="admin-category-form" className="admin-core-form" onSubmit={(event) => void submit(event)}>
              <div className="form-grid">
                <label className="field-wrap">
                  <span>Tên danh mục <span className="admin-core-required">*</span></span>
                  <input
                    className="field"
                    required
                    maxLength={100}
                    placeholder="Ví dụ: Thiết bị Điện tử..."
                    value={form.name}
                    onChange={(event) =>
                      setForm((value) => ({ ...value, name: event.target.value }))
                    }
                  />
                </label>
                <div className="field-wrap">
                  <label htmlFor="category-parent-select">Danh mục cha</label>
                  {editing ? (
                    <input
                      id="category-parent-select"
                      className="field"
                      disabled
                      readOnly
                      value={form.parentId ? (categoryNames.get(form.parentId) ?? form.parentId) : "Không có (Danh mục gốc)"}
                    />
                  ) : (
                    <SelectBox
                      id="category-parent-select"
                      value={form.parentId ?? ""}
                      options={[
                        { value: "", label: "Không có (Danh mục gốc)" },
                        ...records.map((category) => ({
                          value: category.categoryId,
                          label: category.name,
                        })),
                      ]}
                      onChange={(nextValue) =>
                        setForm((value) => ({ ...value, parentId: nextValue || null }))
                      }
                    />
                  )}
                </div>
                <label className="field-wrap">
                  Thứ tự hiển thị
                  <input
                    className="field"
                    type="number"
                    min="0"
                    required
                    value={form.sortOrder}
                    onChange={(event) =>
                      setForm((value) => ({ ...value, sortOrder: Number(event.target.value) }))
                    }
                  />
                </label>
                {editing && (
                  <div className="field-wrap">
                    <label htmlFor="category-status-select">Trạng thái</label>
                    <SelectBox
                      id="category-status-select"
                      value={form.isActive ? "active" : "inactive"}
                      options={[
                        { value: "active", label: "Đang hiển thị" },
                        { value: "inactive", label: "Đã ẩn" },
                      ]}
                      onChange={(nextValue) =>
                        setForm((value) => ({
                          ...value,
                          isActive: nextValue === "active",
                        }))
                      }
                    />
                  </div>
                )}
              </div>
              {editing && (
                <p className="admin-core-hint">
                  Không thể thay đổi danh mục cha sau khi khởi tạo. Bạn có thể ẩn hoặc bật hiển thị lại danh mục bất cứ lúc nào.
                </p>
              )}
              <label className="field-wrap">
                Mô tả
                <textarea
                  className="textarea-field"
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((value) => ({ ...value, description: event.target.value }))
                  }
                />
              </label>
            </form>
        </Modal>
      )}
      {deleting && (
        <Modal
          open
          size="sm"
          tone="danger"
          panelClassName="admin-core-dialog"
          title="Xóa danh mục?"
          busy={busy}
          onClose={() => setDeleting(null)}
          footer={<>
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => setDeleting(null)}>
              Hủy
            </button>
            <button type="button" className="button button-danger" disabled={busy || !deleting} onClick={() => deleting && void removeCategory(deleting)}>
              {busy ? "Đang xóa…" : "Xác nhận xóa"}
            </button>
          </>}
        >
          <p>
            Bạn có chắc muốn xóa danh mục <strong>{categoryToDelete?.name}</strong>? Thao tác này có thể ảnh hưởng đến các sản phẩm đang thuộc danh mục.
          </p>
          {error && <Notice tone="danger" role="alert">{error}</Notice>}
        </Modal>
      )}
    </div>
  );
}

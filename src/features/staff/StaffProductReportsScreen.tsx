"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ThumbnailBox } from "@/components/ui/BackendImage";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { AdminPagination, Badge, Card, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { resolveImageUrl } from "@/lib/presentation";
import { REPORT_STATUS, semanticStatusTone, statusLabel } from "@/lib/status-labels";
import {
  productReportsService,
  type ProductReportAction,
  type ProductReportItem,
} from "./services/product-reports.service";
import "./staff.css";

const FINALIZED_REPORT_STATUSES = new Set(["RESOLVED", "DISMISSED"]);
const isReportFinalized = (status: string) => FINALIZED_REPORT_STATUSES.has(status.toUpperCase());

const STATUS_FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "PENDING", label: "Chờ xử lý" },
  { value: "INVESTIGATING", label: "Đang xem xét" },
  { value: "RESOLVED", label: "Đã xử lý" },
  { value: "DISMISSED", label: "Đã bác" },
];

const REASON_OPTIONS = [
  { value: "", label: "Tất cả lý do" },
  { value: "Counterfeit", label: "Hàng giả / Nhái" },
  { value: "ProhibitedItem", label: "Hàng cấm" },
  { value: "IncorrectDescription", label: "Sai mô tả" },
  { value: "OffensiveContent", label: "Nội dung phản cảm" },
  { value: "Other", label: "Khác" },
];

const REASON_LABELS: Record<string, string> = {
  COUNTERFEIT: "Hàng giả / Nhái",
  PROHIBITEDITEM: "Hàng cấm",
  INCORRECTDESCRIPTION: "Sai mô tả",
  OFFENSIVECONTENT: "Nội dung phản cảm",
  OTHER: "Khác",
};

function reasonLabel(reason: string): string {
  return REASON_LABELS[reason.toUpperCase().replace(/[^A-Z]/g, "")] ?? reason;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(d)
    : "—";
}

export function StaffProductReportsScreen() {
  const [page, setPage] = useState(1);
  const [selectedPageSize, setSelectedPageSize] = useState(10);
  const [status, setStatus] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [keyword, setKeyword] = useState("");

  const [selected, setSelected] = useState<ProductReportItem | null>(null);
  const [action, setAction] = useState<ProductReportAction>("INVESTIGATE");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reports = useApiResource(
    `staff-product-reports:${page}:${selectedPageSize}:${status}:${reasonFilter}`,
    (signal) =>
      productReportsService.list(
        {
          page,
          pageSize: selectedPageSize,
          status: status || undefined,
          reason: reasonFilter || undefined,
        },
        signal,
      ),
    { keepPreviousData: true },
  );

  const items = useMemo(() => {
    const raw = reports.data?.items ?? [];
    const q = keyword.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.productId.toLowerCase().includes(q),
    );
  }, [reports.data?.items, keyword]);

  function openModal(report: ProductReportItem) {
    setSelected(report);
    setAction("INVESTIGATE");
    setNote("");
    setError("");
  }

  async function handleDecide(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    const trimmed = note.trim();
    if (trimmed.length < 5) {
      setError("Vui lòng nhập lý do xử lý ít nhất 5 ký tự.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      await productReportsService.moderate(selected.id, action, trimmed);
      setNotice(`Đã cập nhật xử lý báo cáo cho "${selected.productName}".`);
      setSelected(null);
      reports.reload();
    } catch (cause) {
      const msg = formatError(describeError(cause, { operation: "write" }));
      setError(cause instanceof ApiError && cause.traceId ? `${msg} (Trace: ${cause.traceId})` : msg);
    } finally {
      setBusy(false);
    }
  }

  const pagination = reports.data?.pagination;
  const totalCount = pagination?.totalCount ?? items.length;
  const pageSize = pagination?.pageSize ?? selectedPageSize;

  return (
    <div className="page-stack">
      <PageHeading
        overline="Nghiệp vụ Staff"
        title="Báo cáo sản phẩm"
        description="Kiểm tra bằng chứng vi phạm, ảnh sản phẩm và đưa ra quyết định xử lý."
      />

      <Card className="card-pad staff-filter-card">
        <FluidChoiceBar
          mode="filter"
          ariaLabel="Lọc theo trạng thái báo cáo"
          options={STATUS_FILTERS}
          value={status}
          onChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
        />
        <div className="staff-filters">
          <label className="field-wrap staff-grow">
            <span>Tìm nhanh</span>
            <input
              className="field"
              placeholder="Tên sản phẩm, nội dung mô tả..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
          <label className="field-wrap">
            <span>Lý do vi phạm</span>
            <select
              className="select-field"
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
            >
              {REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              setStatus("");
              setReasonFilter("");
              setKeyword("");
              setPage(1);
            }}
          >
            Xóa lọc
          </button>
        </div>
      </Card>

      {notice && (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}

      <Card>
        {reports.error && (
          <ErrorState cause={reports.error} operation="read" onRetry={reports.reload} title="Cần kiểm tra định tuyến Gateway cho CatalogService." />
        )}

        {reports.loading && !reports.data ? (
          <TableSkeleton rows={5} cols={6} label="Đang tải báo cáo sản phẩm…" />
        ) : items.length ? (
          <div className="table-scroll">
            <table className="data-table staff-table staff-table-wide">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>Ảnh</th>
                  <th>Sản phẩm</th>
                  <th>Lý do</th>
                  <th>Mô tả</th>
                  <th>Bằng chứng</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th className="staff-end">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((report) => {
                  const thumb = resolveImageUrl(report.productPrimaryImageUrl ?? report.evidenceImages?.[0] ?? null);
                  const finalized = isReportFinalized(report.status);
                  const evidenceCount = report.evidenceImages?.length ?? 0;
                  return (
                    <tr
                      key={report.id}
                      className="clickable-row"
                      onClick={() => openModal(report)}
                      title="Nhấn để xem chi tiết & xử lý báo cáo"
                    >
                      <td>
                        <ThumbnailBox src={thumb} alt={report.productName} />
                      </td>
                      <td style={{ minWidth: 160, maxWidth: 220 }}>
                        <strong style={{ display: "block", lineHeight: 1.35 }}><TruncatedText text={report.productName} label="Tên sản phẩm" maxWidth={160} /></strong>
                        <small className="mono staff-muted">
                          {report.productId.slice(0, 8)}…
                        </small>
                      </td>
                      <td>
                        <Badge tone="slate">{reasonLabel(report.reason)}</Badge>
                      </td>
                      <td style={{ maxWidth: 200 }}>
                        <p className="staff-clamp">
                          <TruncatedText text={report.description} label="Mô tả báo cáo" maxWidth={150} />
                        </p>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {evidenceCount > 0 && (
                          <div className="staff-sub">
                            {evidenceCount} ảnh
                          </div>
                        )}
                        <EvidenceThumbnailGrid
                          urls={report.evidenceImages}
                          size={40}
                          title={`Bằng chứng: ${report.productName}`}
                        />
                      </td>
                      <td>
                        <Badge tone={semanticStatusTone(report.status)}>{statusLabel(REPORT_STATUS, report.status)}</Badge>
                      </td>
                      <td className="staff-muted">
                        {formatDate(report.createdAt)}
                      </td>
                      <td className="staff-end" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => openModal(report)}
                        >
                          {finalized ? "Xem chi tiết" : "Xử lý"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          !reports.error && <NoData title="Chưa có báo cáo phù hợp" />
        )}

        {pagination && (
          <AdminPagination
            page={page}
            pageSize={pageSize}
            totalItems={totalCount}
            totalPages={pagination.totalPages}
            loading={reports.loading}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPage(1); setSelectedPageSize(size); }}
            itemLabel="báo cáo"
          />
        )}
      </Card>

      {selected && (
        <Modal
          open
          size="md"
          panelClassName="staff-dialog"
          title={selected.productName}
          busy={busy}
          onClose={() => setSelected(null)}
          footer={
            <>
              <button
                className="button button-secondary"
                type="button"
                disabled={busy}
                onClick={() => setSelected(null)}
              >
                Đóng
              </button>
              {!isReportFinalized(selected.status) && (
                <button
                  className={`button ${action === "BAN_PRODUCT" ? "button-danger" : "button-primary"}`}
                  type="submit"
                  form="product-report-decision"
                  disabled={busy || note.trim().length < 5}
                >
                  {busy ? "Đang xử lý…" : "Lưu quyết định"}
                </button>
              )}
            </>
          }
        >
          <p className="staff-dialog-meta">
            Mã báo cáo: <code>{selected.id}</code> · Mã SP: <code>{selected.productId}</code>
          </p>

          <div className="staff-summary">
            <ThumbnailBox
              src={resolveImageUrl(selected.productPrimaryImageUrl ?? null)}
              alt={selected.productName}
              size={72}
            />
            <div className="staff-facts">
              <div className="info-row">
                <span>Trạng thái</span>
                <Badge tone={semanticStatusTone(selected.status)}>{statusLabel(REPORT_STATUS, selected.status)}</Badge>
              </div>
              <div className="info-row">
                <span>Lý do vi phạm</span>
                <strong>{reasonLabel(selected.reason)}</strong>
              </div>
              <div className="info-row">
                <span>Ngày gửi</span>
                <span>{formatDate(selected.createdAt)}</span>
              </div>
            </div>
          </div>

          <div className="staff-block">
            <span className="staff-label">Mô tả chi tiết từ người báo cáo</span>
            <p className="staff-quote">{selected.description}</p>
          </div>

          <div className="staff-block">
            <span className="staff-label">Ảnh bằng chứng ({selected.evidenceImages?.length ?? 0})</span>
            <EvidenceThumbnailGrid
              urls={selected.evidenceImages}
              size={84}
              title={`Bằng chứng: ${selected.productName}`}
            />
          </div>

          {selected.resolutionNote && (
            <Notice as="div" tone="success" className="staff-record">
              <strong>
                Kết quả xử lý {selected.reviewedAt ? `(${formatDate(selected.reviewedAt)})` : ""}
              </strong>
              <p>{selected.resolutionNote}</p>
            </Notice>
          )}

          {error && (
            <Notice tone="danger" role="alert">
              {error}
            </Notice>
          )}

          {!isReportFinalized(selected.status) && (
            <form id="product-report-decision" onSubmit={handleDecide} className="staff-form staff-section">
              <label className="field-wrap">
                <span>Quyết định kiểm duyệt</span>
                <select
                  className="select-field"
                  value={action}
                  disabled={busy}
                  onChange={(e) => setAction(e.target.value as ProductReportAction)}
                >
                  <option value="INVESTIGATE">Tiếp tục xem xét</option>
                  <option value="DISMISS">Bác báo cáo</option>
                  <option value="BAN_PRODUCT">Cấm bán sản phẩm</option>
                </select>
              </label>
              <label className="field-wrap">
                <span>Lý do xử lý (tối thiểu 5 ký tự)</span>
                <textarea
                  className="textarea-field"
                  rows={3}
                  minLength={5}
                  maxLength={2000}
                  required
                  disabled={busy}
                  placeholder="Nhập ghi chú xử lý cho báo cáo này..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

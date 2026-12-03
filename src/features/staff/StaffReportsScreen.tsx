"use client";

import { refundWorkflowStatusTone } from "@/lib/order-status-tone";
import { useState, type FormEvent } from "react";
import { EvidenceThumbnailGrid } from "@/components/ui/ImageLightbox";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import {
  AdminPagination,
  Badge,
  Card,
  NoData,
  PageHeading,
} from "@/components/ui/Primitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { REPORT_REFUND_STATUS, statusLabel } from "@/lib/status-labels";
import { ApiError } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { formatDateTimeSplitVN } from "@/lib/date-time";
import {
  adminReportsService,
  canRetryReportRefund,
  reportStatusLabel,
  reportStatusTone,
  reportViolationTypeLabel,
  type AdminReportItem,
  type ResolveReportPayload,
} from "@/features/admin/services/admin-reports.service";
import { extractAdminError } from "@/features/admin/services/admin-helpers";
import "./staff.css";

type ActionType = "resolve" | "dismiss" | "hideReview" | null;

function normalizeTargetRole(role?: string): "Account" | "Buyer" | "Seller" {
  const r = (role ?? "").toLowerCase();
  if (r === "seller") return "Seller";
  if (r === "buyer") return "Buyer";
  return "Account";
}

export function StaffReportsScreen() {
  const [status, setStatus] = useState("");
  const [violationType, setViolationType] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedReport, setSelectedReport] = useState<AdminReportItem | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundFailure, setRefundFailure] = useState<unknown>(null);

  // Actions
  const [actionType, setActionType] = useState<ActionType>(null);
  const [dismissNote, setDismissNote] = useState("");
  const [reviewIdToHide, setReviewIdToHide] = useState("");
  const [hideReviewReason, setHideReviewReason] = useState("");
  const [resolveForm, setResolveForm] = useState<{
    targetRole: "Account" | "Buyer" | "Seller";
    penaltyApplied: "Warning" | "DeductPoints" | "Restriction" | "BanAccount" | "Other";
    scoreDeduction: number;
    banAccount: boolean;
    suspendSellerShop: boolean;
    durationDays: string;
    policyClauseCode: string;
    resolutionNote: string;
  }>({
    targetRole: "Account",
    penaltyApplied: "DeductPoints",
    scoreDeduction: 10,
    banAccount: false,
    suspendSellerShop: false,
    durationDays: "7",
    policyClauseCode: "",
    resolutionNote: "",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);
  const [saved, setSaved] = useState("");

  const query = {
    page,
    pageSize,
    status: status || undefined,
    violationType: violationType || undefined,
  };

  const reports = useApiResource(
    `staff-reports:${page}:${pageSize}:${status}:${violationType}`,
    (signal) => adminReportsService.list(query, signal),
    { keepPreviousData: true },
  );

  const records = reports.data?.items ?? [];

  function handleError(cause: unknown, fallback: string) {
    if (cause instanceof ApiError) {
      setError({ message: cause.message, traceId: cause.traceId });
    } else {
      setError(extractAdminError(cause, fallback));
    }
  }

  function openDetail(item: AdminReportItem) {
    setSelectedReport(item);
    setActionType(null);
    setDismissNote("");
    setResolveForm({
      targetRole: normalizeTargetRole(item.targetRole),
      penaltyApplied: "DeductPoints",
      scoreDeduction: 10,
      banAccount: false,
      suspendSellerShop: false,
      durationDays: "7",
      policyClauseCode: "",
      resolutionNote: "",
    });
    setError(null);
    setSaved("");
  }

  function closeDetail() {
    setSelectedReport(null);
    setActionType(null);
    setDismissNote("");
    setError(null);
    setSaved("");
  }

  async function submitDismiss(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedReport) return;
    if (dismissNote.trim().length < 10) {
      setError({ message: "Lý do bác bỏ phải có ít nhất 10 ký tự." });
      return;
    }

    setBusy(true);
    setError(null);
    setSaved("");
    try {
      await adminReportsService.dismiss(selectedReport.reportId, {
        resolutionNote: dismissNote.trim(),
      });
      setSaved("Đã bác bỏ báo cáo vi phạm.");
      setActionType(null);
      reports.reload();
      setSelectedReport((prev) =>
        prev
          ? {
              ...prev,
              status: "Rejected",
              resolutionNote: dismissNote.trim(),
              resolvedAt: new Date().toISOString(),
            }
          : null,
      );
    } catch (cause) {
      handleError(cause, "Không thể bác bỏ báo cáo.");
    } finally {
      setBusy(false);
    }
  }

  async function submitHideReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = reviewIdToHide.trim();
    const r = hideReviewReason.trim();
    if (!id) {
      setError({ message: "Vui lòng nhập mã đánh giá." });
      return;
    }
    if (!r) {
      setError({ message: "Vui lòng nhập lý do ẩn đánh giá." });
      return;
    }

    setBusy(true);
    setError(null);
    setSaved("");
    try {
      await adminReportsService.hideReview(id, r);
      setSaved("Đã ẩn đánh giá vi phạm thành công.");
      setActionType(null);
    } catch (cause) {
      handleError(cause, "Không thể ẩn đánh giá vi phạm.");
    } finally {
      setBusy(false);
    }
  }

  async function retryRefund() {
    if (!selectedReport || refundBusy) return;
    setRefundBusy(true);
    setRefundFailure(null);
    try {
      await adminReportsService.retryRefund(selectedReport.reportId);
      setSelectedReport(null);
      reports.reload();
    } catch (cause) {
      setRefundFailure(cause);
    } finally {
      setRefundBusy(false);
    }
  }

  async function submitResolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedReport) return;
    if (resolveForm.resolutionNote.trim().length < 10) {
      setError({ message: "Quyết định xử lý phải có ít nhất 10 ký tự." });
      return;
    }

    const score = Number(resolveForm.scoreDeduction);
    if (Number.isNaN(score) || score < 0 || score > 50) {
      setError({ message: "Điểm uy tín trừ phải là số nguyên từ 0 đến 50." });
      return;
    }

    setBusy(true);
    setError(null);
    setSaved("");

    const payload: ResolveReportPayload = {
      targetRole: resolveForm.targetRole,
      penaltyApplied: resolveForm.banAccount
        ? "BanAccount"
        : resolveForm.penaltyApplied,
      scoreDeduction: score,
      banAccount: resolveForm.banAccount,
      suspendSellerShop: resolveForm.suspendSellerShop,
      durationDays: resolveForm.durationDays ? Number(resolveForm.durationDays) : null,
      policyClauseCode: resolveForm.policyClauseCode.trim() || undefined,
      resolutionNote: resolveForm.resolutionNote.trim(),
    };

    try {
      await adminReportsService.resolve(selectedReport.reportId, payload);
      setSaved("Đã ban hành quyết định xử lý báo cáo vi phạm thành công.");
      setActionType(null);
      reports.reload();
      setSelectedReport((prev) =>
        prev
          ? {
              ...prev,
              status: "Resolved",
              resolutionNote: resolveForm.resolutionNote.trim(),
              resolvedAt: new Date().toISOString(),
            }
          : null,
      );
    } catch (cause) {
      handleError(cause, "Không thể xử lý báo cáo vi phạm.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        overline="Nghiệp vụ Vận hành (Staff)"
        title="Khiếu nại & Vi phạm"
        description="Tiếp nhận, kiểm tra chứng cứ và ban hành quyết định xử lý báo cáo vi phạm từ người dùng sàn."
      />

      <Card className="card-pad">
        <div className="staff-filters">
          <label className="field-wrap">
            Trạng thái xử lý
            <select
              className="select-field"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Pending">Chờ xử lý</option>
              <option value="UnderReview">Đang xem xét</option>
              <option value="Resolved">Đã giải quyết</option>
              <option value="Rejected">Đã bác bỏ</option>
            </select>
          </label>

          <label className="field-wrap">
            Loại vi phạm
            <select
              className="select-field"
              value={violationType}
              onChange={(e) => {
                setViolationType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả loại vi phạm</option>
              <option value="Fraud">Gian lận / Lừa đảo</option>
              <option value="Harassment">Quấy rối / Xúc phạm</option>
              <option value="Counterfeit">Hàng giả / Vi phạm</option>
              <option value="Spam">Spam / Tin rác</option>
              <option value="Other">Khác</option>
            </select>
          </label>
        </div>
      </Card>

      <Card>
        {reports.error && <ErrorState cause={reports.error} operation="read" onRetry={reports.reload} title="Không thể tải danh sách báo cáo vi phạm." />}

        {reports.loading && !reports.data ? (
          <TableSkeleton rows={5} cols={5} label="Đang nạp danh sách báo cáo…" />
        ) : records.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table staff-table">
              <thead>
                <tr>
                  <th style={{ width: "18%" }}>Mã báo cáo</th>
                  <th style={{ width: "28%" }}>Loại vi phạm</th>
                  <th style={{ width: "16%" }}>Đối tượng</th>
                  <th style={{ width: "18%" }}>Trạng thái</th>
                  <th style={{ width: "20%" }}>Thời gian gửi</th>
                </tr>
              </thead>
              <tbody>
                {records.map((item) => {
                  const split = formatDateTimeSplitVN(item.createdAt);
                  const time = split?.time ?? "—";
                  const date = split?.date || "—";
                  return (
                    <tr
                      key={item.reportId}
                      className="clickable-row"
                      onClick={() => openDetail(item)}
                      title="Nhấn để xem chi tiết & xử lý báo cáo"
                    >
                      <td className="staff-break">
                        <code>{item.reportId.slice(0, 8)}…</code>
                      </td>
                      <td>
                        <strong>{reportViolationTypeLabel(item.violationType)}</strong>
                      </td>
                      <td>
                        <Badge tone={item.targetRole === "Seller" ? "amber" : "indigo"}>
                          {item.targetRole}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={reportStatusTone(item.status)}>
                          {reportStatusLabel(item.status)}
                        </Badge>
                      </td>
                      <td>
                        <strong>{time}</strong>
                        <span className="staff-sub">{date}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <NoData title="Không tìm thấy báo cáo nào phù hợp điều kiện lọc." />
        )}

        <AdminPagination
          page={page}
          pageSize={reports.data?.pageSize ?? pageSize}
          totalItems={reports.data?.total ?? 0}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
          loading={reports.loading}
        />
      </Card>

      {/* Modal chi tiết & xử lý báo cáo */}
      {selectedReport && (
        <Modal
          open
          size="md"
          panelClassName="staff-dialog"
          title="Chi tiết báo cáo vi phạm"
          busy={busy}
          onClose={closeDetail}
          footer={
            selectedReport.status !== "Resolved" && selectedReport.status !== "Rejected" ? (
              <>
                {actionType === null && (
                  <>
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => {
                        setActionType("hideReview");
                        setReviewIdToHide(selectedReport.referenceId ?? "");
                        setHideReviewReason(selectedReport.description ?? "");
                      }}
                    >
                      Ẩn đánh giá vi phạm
                    </button>
                    <button
                      type="button"
                      className="button button-danger"
                      onClick={() => setActionType("dismiss")}
                    >
                      Bác bỏ báo cáo
                    </button>
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={() => setActionType("resolve")}
                    >
                      Ban hành quyết định xử lý
                    </button>
                  </>
                )}
                {actionType !== null && (
                  <button
                    key="cancel"
                    type="button"
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() => setActionType(null)}
                  >
                    Hủy
                  </button>
                )}
                {actionType === "dismiss" && (
                  <button
                    key="dismiss"
                    type="submit"
                    form="report-dismiss-form"
                    className="button button-danger"
                    disabled={busy || dismissNote.trim().length < 10}
                  >
                    {busy ? "Đang xử lý…" : "Xác nhận bác bỏ"}
                  </button>
                )}
                {actionType === "resolve" && (
                  <button
                    key="resolve"
                    type="submit"
                    form="report-resolve-form"
                    className="button button-primary"
                    disabled={busy || resolveForm.resolutionNote.trim().length < 10}
                  >
                    {busy ? "Đang xử lý…" : "Xác nhận ban hành quyết định"}
                  </button>
                )}
                {actionType === "hideReview" && (
                  <button
                    key="hide"
                    type="submit"
                    form="report-hide-review-form"
                    className="button button-danger"
                    disabled={busy || !reviewIdToHide.trim() || !hideReviewReason.trim()}
                  >
                    {busy ? "Đang xử lý…" : "Xác nhận ẩn đánh giá"}
                  </button>
                )}
              </>
            ) : undefined
          }
        >
          <p className="staff-dialog-meta">
            Mã báo cáo: <code>{selectedReport.reportId}</code>
          </p>

          <div className="staff-facts">
            <div className="info-row">
              <span>Người gửi báo cáo (Reporter):</span>
              <code>{selectedReport.reporterId}</code>
            </div>
            <div className="info-row">
              <span>Người bị báo cáo (Reported):</span>
              <code>{selectedReport.reportedUserId}</code>
            </div>
            <div className="info-row">
              <span>Phân loại vi phạm:</span>
              <strong>{reportViolationTypeLabel(selectedReport.violationType)}</strong>
            </div>
            <div className="info-row">
              <span>Trạng thái hiện tại:</span>
              <Badge tone={reportStatusTone(selectedReport.status)}>
                {reportStatusLabel(selectedReport.status)}
              </Badge>
            </div>
            {selectedReport.refundStatus && selectedReport.refundStatus !== "None" && (
              <div className="info-row staff-wrap">
                <span>Hoàn tiền sau xử lý:</span>
                <Badge tone={refundWorkflowStatusTone(selectedReport.refundStatus)}>{statusLabel(REPORT_REFUND_STATUS, selectedReport.refundStatus)}</Badge>
                {canRetryReportRefund(selectedReport.refundStatus) && (
                  <button type="button" className="button button-secondary button-small" disabled={refundBusy} onClick={() => void retryRefund()}>
                    {refundBusy ? "Đang thử lại…" : "Thử hoàn tiền lại"}
                  </button>
                )}
                {refundFailure != null && <ErrorState cause={refundFailure} operation="write" />}
              </div>
            )}
            {selectedReport.referenceId && (
              <div className="info-row">
                <span>Tham chiếu liên quan ({selectedReport.referenceType || "Đối tượng"}):</span>
                <code>{selectedReport.referenceId}</code>
              </div>
            )}
          </div>

          <div className="staff-block">
            <span className="staff-label">Nội dung mô tả từ người tố cáo:</span>
            <p className="staff-quote">{selectedReport.description}</p>
          </div>

          {selectedReport.evidenceUrls && selectedReport.evidenceUrls.length > 0 && (
            <div className="staff-block">
              <span className="staff-label">Bằng chứng đính kèm ({selectedReport.evidenceUrls.length}):</span>
              <EvidenceThumbnailGrid urls={selectedReport.evidenceUrls} size={72} title="Bằng chứng khiếu nại" />
            </div>
          )}

          {selectedReport.resolutionNote && (
            <Notice as="div" tone="success" className="staff-record">
              <strong>Biên bản xử lý trước đó:</strong>
              <p>{selectedReport.resolutionNote}</p>
            </Notice>
          )}

          {/* Chỉ hiển thị các biểu mẫu thao tác khi báo cáo chưa bị đóng */}
          {selectedReport.status !== "Resolved" && selectedReport.status !== "Rejected" && (
            <>
              {/* Form Bác bỏ */}
              {actionType === "dismiss" && (
                <form id="report-dismiss-form" onSubmit={submitDismiss} className="staff-form staff-section">
                  <h3>Bác bỏ báo cáo vi phạm</h3>
                  <label className="field-wrap">
                    <span>Lý do bác bỏ (tối thiểu 10 ký tự) <span className="staff-required">*</span></span>
                    <textarea
                      className="textarea-field"
                      required
                      maxLength={500}
                      placeholder="Nêu rõ lý do không tiếp nhận hoặc khiếu nại không đủ căn cứ xác thực..."
                      value={dismissNote}
                      onChange={(e) => setDismissNote(e.target.value)}
                    />
                  </label>
                </form>
              )}

              {/* Form Xử lý vi phạm */}
              {actionType === "resolve" && (
                <form id="report-resolve-form" onSubmit={submitResolve} className="staff-form staff-section">
                  <h3>Ban hành chế tài xử lý vi phạm</h3>

                  <div className="staff-pair">
                    <label className="field-wrap">
                      Đối tượng áp dụng chế tài
                      <select
                        className="select-field"
                        value={resolveForm.targetRole}
                        onChange={(e) =>
                          setResolveForm((prev) => ({
                            ...prev,
                            targetRole: e.target.value as "Account" | "Buyer" | "Seller",
                          }))
                        }
                      >
                        <option value="Account">Toàn bộ tài khoản</option>
                        <option value="Buyer">Tư cách Người mua (Buyer)</option>
                        <option value="Seller">Tư cách Gian hàng (Seller)</option>
                      </select>
                    </label>

                    <label className="field-wrap">
                      Biện pháp xử lý chính
                      <select
                        className="select-field"
                        value={resolveForm.penaltyApplied}
                        onChange={(e) =>
                          setResolveForm((prev) => ({
                            ...prev,
                            penaltyApplied: e.target.value as "Warning" | "DeductPoints" | "Restriction" | "BanAccount" | "Other",
                          }))
                        }
                      >
                        <option value="Warning">Cảnh cáo nhắc nhở</option>
                        <option value="DeductPoints">Trừ điểm uy tín</option>
                        <option value="Restriction">Đình chỉ quyền bán hàng</option>
                        <option value="BanAccount">Khóa tài khoản</option>
                        <option value="Other">Hình thức khác</option>
                      </select>
                    </label>
                  </div>

                  <div className="staff-pair">
                    <label className="field-wrap">
                      Số điểm uy tín trừ (0 - 50)
                      <input
                        type="number"
                        className="field"
                        min={0}
                        max={50}
                        value={resolveForm.scoreDeduction}
                        onChange={(e) =>
                          setResolveForm((prev) => ({
                            ...prev,
                            scoreDeduction: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </label>

                    <label className="field-wrap">
                      Thời hạn áp dụng (ngày)
                      <input
                        type="number"
                        className="field"
                        min={1}
                        max={365}
                        value={resolveForm.durationDays}
                        onChange={(e) =>
                          setResolveForm((prev) => ({
                            ...prev,
                            durationDays: e.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <label className="staff-check">
                    <input
                      type="checkbox"
                      checked={resolveForm.suspendSellerShop}
                      onChange={(e) =>
                        setResolveForm((prev) => ({
                          ...prev,
                          suspendSellerShop: e.target.checked,
                          penaltyApplied: e.target.checked ? "Restriction" : prev.penaltyApplied,
                        }))
                      }
                    />
                    <span>Tạm đình chỉ quyền bán hàng (nếu là người bán)</span>
                  </label>

                  <label className="staff-check staff-check-danger">
                    <input
                      type="checkbox"
                      checked={resolveForm.banAccount}
                      onChange={(e) =>
                        setResolveForm((prev) => ({
                          ...prev,
                          banAccount: e.target.checked,
                          penaltyApplied: e.target.checked ? "BanAccount" : prev.penaltyApplied === "BanAccount" ? "DeductPoints" : prev.penaltyApplied,
                        }))
                      }
                    />
                    <strong>Khóa tài khoản toàn diện</strong>
                  </label>

                  <label className="field-wrap">
                    <span>Quyết định xử lý & Căn cứ chế tài (tối thiểu 10 ký tự) <span className="staff-required">*</span></span>
                    <textarea
                      className="textarea-field"
                      required
                      maxLength={2000}
                      placeholder="Ghi rõ nội dung kết luận vi phạm và căn cứ áp dụng chế tài..."
                      value={resolveForm.resolutionNote}
                      onChange={(e) =>
                        setResolveForm((prev) => ({
                          ...prev,
                          resolutionNote: e.target.value,
                        }))
                      }
                    />
                  </label>
                </form>
              )}

              {/* Form Ẩn đánh giá vi phạm */}
              {actionType === "hideReview" && (
                <form id="report-hide-review-form" onSubmit={submitHideReview} className="staff-form staff-section">
                  <h3>Ẩn đánh giá vi phạm</h3>
                  <p className="staff-hint">
                    Hành động này sẽ ẩn đánh giá khỏi giao diện công khai và tự động hoàn trả điểm uy tín cho người bị đánh giá tiêu cực.
                  </p>
                  <label className="field-wrap">
                    <span>Mã đánh giá <span className="staff-required">*</span></span>
                    <input
                      className="field"
                      required
                      value={reviewIdToHide}
                      onChange={(e) => setReviewIdToHide(e.target.value)}
                      placeholder="Mã định danh đánh giá..."
                    />
                  </label>
                  <label className="field-wrap">
                    <span>Lý do ẩn đánh giá <span className="staff-required">*</span></span>
                    <textarea
                      className="textarea-field"
                      required
                      value={hideReviewReason}
                      onChange={(e) => setHideReviewReason(e.target.value)}
                      placeholder="Nêu rõ lý do vi phạm (bôi nhọ, ngôn từ kích động, xúc phạm)..."
                    />
                  </label>
                </form>
              )}
            </>
          )}

          {saved && (
            <Notice tone="success" role="status">
              {saved}
            </Notice>
          )}

          {error && (
            <Notice as="div" tone="danger" role="alert">
              {error.message}
            </Notice>
          )}
        </Modal>
      )}
    </div>
  );
}

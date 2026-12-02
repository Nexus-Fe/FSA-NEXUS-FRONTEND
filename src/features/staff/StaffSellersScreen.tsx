"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { AdminPagination, Badge, Card, NoData, PageHeading, TruncatedText } from "@/components/ui/Primitives";
import { FluidChoiceBar } from "@/components/ui/FluidChoiceBar";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { ErrorState } from "@/components/ui/States";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { SELLER_PROFILE_STATUS, TRUST_LEVEL, semanticStatusTone, statusLabel as mapStatusLabel } from "@/lib/status-labels";
import { StaffWarehouseRetry } from "./StaffWarehouseRetry";
import { sellerRegistrationsService, type SellerRegistration } from "./services/seller-registrations.service";
import "./staff.css";

const statuses = [
  { value: "", label: "Tất cả" },
  { value: "Pending", label: "Chờ duyệt" },
  { value: "Approved", label: "Đã duyệt" },
  { value: "Rejected", label: "Từ chối" },
];

function statusLabel(status: string): string {
  const value = status.toUpperCase();
  if (value === "PENDING" || value === "PENDING_APPROVAL") return "Chờ duyệt";
  if (value === "APPROVED") return "Đã duyệt";
  if (value === "REJECTED") return "Từ chối";
  return status;
}

function statusTone(status: string): "sky" | "green" | "amber" | "slate" | "red" {
  const value = status.toUpperCase();
  if (value === "APPROVED") return "green";
  if (value === "REJECTED") return "red";
  if (value === "PENDING" || value === "PENDING_APPROVAL") return "amber";
  return "slate";
}

function isPending(status: string): boolean {
  return ["PENDING", "PENDING_APPROVAL"].includes(status.toUpperCase());
}

function documentUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function DocumentLink({
  label,
  url,
  onPreview,
}: {
  label: string;
  url?: string | null;
  onPreview?: (label: string, url: string) => void;
}) {
  const href = documentUrl(url);
  if (!href) {
    return (
      <div className="info-row">
        <span>{label}</span>
        <strong>Chưa có dữ liệu</strong>
      </div>
    );
  }

  return (
    <div className="info-row">
      <span>{label}</span>
      <div className="staff-inline">
        {onPreview && (
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => onPreview(label, href)}
          >
            <Icon name="eye" size={13} /> Xem ảnh trực tiếp
          </button>
        )}
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="staff-link"
        >
          Mở tab mới ↗
        </a>
      </div>
    </div>
  );
}

function DocPreviewModal({
  previewDoc,
  onClose,
}: {
  previewDoc: { label: string; url: string } | null;
  onClose: () => void;
}) {
  if (!previewDoc) return null;
  return (
    <Modal
      open
      size="lg"
      panelClassName="staff-dialog"
      title={previewDoc.label}
      onClose={onClose}
      footer={
        <a
          href={previewDoc.url}
          target="_blank"
          rel="noopener noreferrer"
          className="button button-secondary"
        >
          Mở ảnh gốc ↗
        </a>
      }
    >
      <div className="staff-doc-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={previewDoc.url} alt={previewDoc.label} />
      </div>
    </Modal>
  );
}

export function StaffSellersScreen() {
  const router = useRouter();
  const isAdmin = usePathname().startsWith("/admin/");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const registrations = useApiResource(`seller-registrations:${status}:${page}:${pageSize}`, (signal) => sellerRegistrationsService.list({ page, limit: pageSize, status }, signal), { keepPreviousData: true });
  const records = registrations.data?.items ?? [];

  return <div className="page-stack">
    <PageHeading overline="Nghiệp vụ Vận hành" title="Duyệt người bán" description="Hồ sơ đăng ký tài khoản bán hàng." />
    <FluidChoiceBar
      mode="filter"
      ariaLabel="Lọc theo trạng thái hồ sơ"
      options={statuses}
      value={status}
      onChange={(next) => { setStatus(next); setPage(1); }}
    />
    <Card>
      {registrations.error && <ErrorState cause={registrations.error} operation="read" onRetry={registrations.reload} />}
      {records.length ? (
        <div className="table-scroll">
          <table className="data-table staff-table">
            <thead>
              <tr>
                <th style={{ width: "28%" }}>Mã hồ sơ</th>
                <th style={{ width: "28%" }}>Tên shop</th>
                <th style={{ width: "28%" }}>Email doanh nghiệp</th>
                <th style={{ width: "16%" }}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {records.map((registration) => {
                const detailHref = isAdmin ? ROUTES.admin.seller(registration.registrationId) : ROUTES.staff.seller(registration.registrationId);
                return (
                  <tr
                    key={registration.registrationId}
                    className="clickable-row"
                    tabIndex={0}
                    onClick={() => router.push(detailHref)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        router.push(detailHref);
                      }
                    }}
                    title="Nhấn để xem chi tiết hồ sơ người bán"
                  >
                    <td className="staff-break">
                      <Link className="staff-link" href={detailHref} onClick={(event) => event.stopPropagation()}>
                        <code>{registration.registrationId}</code>
                      </Link>
                    </td>
                    <td className="staff-break">
                      <strong><TruncatedText text={registration.shopName} label="Tên gian hàng" maxWidth={180} /></strong>
                    </td>
                    <td className="staff-break">
                      <TruncatedText text={registration.businessEmail ?? "—"} label="Email doanh nghiệp" maxWidth={180} />
                    </td>
                    <td>
                      <Badge tone={statusTone(registration.status)}>
                        {statusLabel(registration.status)}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : registrations.loading ? (
        <TableSkeleton rows={5} cols={4} label="Đang tải hồ sơ…" />
      ) : (
        <NoData
          title={
            registrations.error
              ? "Không tải được hồ sơ"
              : "Không có hồ sơ"
          }
        />
      )}
      {registrations.data && (
        <AdminPagination
          page={page}
          pageSize={registrations.data.limit}
          totalItems={registrations.data.total}
          loading={registrations.loading}
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
          itemLabel="hồ sơ"
        />
      )}
    </Card>
  </div>;
}

function RegistrationDetails({
  registration,
  onPreview,
}: {
  registration: SellerRegistration;
  onPreview?: (label: string, url: string) => void;
}) {
  return <>
    <div className="info-row"><span>Người nộp</span><strong>{registration.applicantName ?? "—"}</strong></div>
    <div className="info-row"><span>Email tài khoản</span><strong>{registration.applicantEmail ?? "—"}</strong></div>
    <div className="info-row"><span>Số điện thoại tài khoản</span><strong>{registration.applicantPhone ?? "—"}</strong></div>
    <div className="info-row"><span>Tên shop</span><strong>{registration.shopName}</strong></div>
    <div className="info-row"><span>Email doanh nghiệp</span><strong>{registration.businessEmail ?? "—"}</strong></div>
    <div className="info-row"><span>Hotline</span><strong>{registration.hotline ?? "—"}</strong></div>
    <div className="info-row"><span>CCCD</span><strong>{registration.identityCardNumber ?? "—"}</strong></div>
    <div className="info-row"><span>Địa chỉ kho</span><strong>{registration.warehouseAddress ?? registration.pickupAddress ?? "—"}</strong></div>
    <div className="info-row"><span>Trạng thái</span><strong><Badge tone={statusTone(registration.status)}>{statusLabel(registration.status)}</Badge></strong></div>
    {registration.rejectionReason && <div className="info-row"><span>Lý do từ chối</span><strong>{registration.rejectionReason}</strong></div>}
    <DocumentLink label="Mặt trước CCCD" url={registration.idCardFrontUrl} onPreview={onPreview} />
    <DocumentLink label="Mặt sau CCCD" url={registration.idCardBackUrl} onPreview={onPreview} />
    <DocumentLink label="Giấy phép kinh doanh" url={registration.businessLicenseUrl} onPreview={onPreview} />
  </>;
}

export function StaffSellerDetailScreen() {
  const id = String(useParams<{ id: string }>().id ?? "");
  const registration = useApiResource(id ? `seller-registration:${id}` : null, (signal) => sellerRegistrationsService.detail(id, signal));
  const sellerId = registration.data?.userId ?? "";
  const sellerProfile = useApiResource(
    sellerId && registration.data?.status?.toUpperCase() === "APPROVED" ? `seller-profile:${sellerId}` : null,
    (signal) => sellerRegistrationsService.getSellerProfile(sellerId, signal),
  );

  const [previewDoc, setPreviewDoc] = useState<{ label: string; url: string } | null>(null);
  const [reason, setReason] = useState("");
  const [suspendReason, setSuspendReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [decided, setDecided] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const canDecide = Boolean(registration.data && isPending(registration.data.status) && !decided);

  async function decide(approved: boolean) {
    if (!canDecide || (!approved && !reason.trim())) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (approved) await sellerRegistrationsService.approve(id);
      else await sellerRegistrationsService.reject(id, reason.trim());
      setDecided(true);
      setSaved(approved ? "Đã phê duyệt hồ sơ." : "Đã từ chối hồ sơ.");
      registration.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể xử lý hồ sơ.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSuspend(suspend: boolean) {
    if (!sellerId) return;
    if (suspend && !suspendReason.trim()) {
      setError("Vui lòng nhập lý do đình chỉ gian hàng.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (suspend) {
        await sellerRegistrationsService.suspendSeller(sellerId, { reason: suspendReason.trim(), durationDays: 30 });
        setSaved("Đã tạm đình chỉ quyền bán hàng của gian hàng.");
      } else {
        await sellerRegistrationsService.reactivateSeller(sellerId, { reason: "Staff khôi phục hoạt động gian hàng" });
        setSaved("Đã kích hoạt lại gian hàng thành công.");
      }
      setSuspendReason("");
      sellerProfile.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể cập nhật trạng thái gian hàng.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-stack">
    <PageHeading title="Chi tiết hồ sơ người bán" description={`Mã hồ sơ: ${id}`} />
    {registration.error && <ErrorState cause={registration.error} operation="read" onRetry={registration.reload} title="Không tải được chi tiết hồ sơ" />}
    {error && <Notice tone="danger" role="alert">{error}</Notice>}
    {saved && <Notice tone="success" role="status">{saved}</Notice>}
    <Card className="card-pad staff-card-body">
      {registration.data ? (
        <div className="staff-facts">
          <RegistrationDetails
            registration={registration.data}
            onPreview={(label, url) => setPreviewDoc({ label, url })}
          />
        </div>
      ) : (
        <NoData title={registration.loading ? "Đang tải hồ sơ…" : registration.error ? "Không tải được chi tiết hồ sơ" : "Không có dữ liệu hồ sơ"} />
      )}
      {canDecide && <>
        <label className="field-wrap">Lý do từ chối<textarea className="textarea-field" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <div className="action-row"><button type="button" className="button button-primary" disabled={busy} onClick={() => void decide(true)}>{busy ? "Đang xử lý…" : "Phê duyệt"}</button><button type="button" className="button button-danger" disabled={busy || !reason.trim()} onClick={() => void decide(false)}>Từ chối</button></div>
      </>}

      {/* Quản lý gian hàng sau khi đã duyệt */}
      {registration.data && registration.data.status?.toUpperCase() === "APPROVED" && sellerId && (
        <div className="staff-section">
          <h2>Quản trị trạng thái gian hàng</h2>
          <StaffWarehouseRetry sellerProfileId={id} />
          {sellerProfile.data && (
            <div className="staff-facts">
              <div className="info-row"><span>Trạng thái gian hàng:</span><strong><Badge tone={semanticStatusTone(sellerProfile.data.status || "Active")}>{mapStatusLabel(SELLER_PROFILE_STATUS, sellerProfile.data.status || "Active")}</Badge></strong></div>
              <div className="info-row"><span>Điểm uy tín:</span><strong>{sellerProfile.data.reputationScore ?? 100} ({mapStatusLabel(TRUST_LEVEL, sellerProfile.data.trustLevel || "Standard")})</strong></div>
              <div className="info-row"><span>Số lần bị kỷ luật:</span><strong>{sellerProfile.data.penaltyCount ?? 0}</strong></div>
            </div>
          )}

          <div className="staff-form">
            <label className="field-wrap">
              <span>Lý do đình chỉ (nếu đình chỉ gian hàng)</span>
              <input
                className="field"
                placeholder="Nhập lý do đình chỉ hoạt động gian hàng..."
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
              />
            </label>
            <div className="action-row">
              <button
                type="button"
                className="button button-danger"
                disabled={busy || !suspendReason.trim()}
                onClick={() => void handleSuspend(true)}
              >
                {busy ? "Đang xử lý…" : "Đình chỉ gian hàng (30 ngày)"}
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={busy}
                onClick={() => void handleSuspend(false)}
              >
                {busy ? "Đang xử lý…" : "Kích hoạt lại gian hàng"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>

    <DocPreviewModal previewDoc={previewDoc} onClose={() => setPreviewDoc(null)} />
  </div>;
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminPagination, Badge, ButtonLink, Card, NoData, PageHeading, SectionHeading, TruncatedText } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { RowActionsMenu } from "@/components/ui/RowActionsMenu";
import { useToast } from "@/components/ui/Toast";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";
import { ROUTES } from "@/constants/routes";
import { useApiResource } from "@/lib/api/use-api-resource";
import { catalogService, type SellerAuctionProductItem } from "../catalog/services/catalog.service";
import { sellerCatalogService } from "./services/catalog.service";

function auctionProductStatus(status?: string): { label: string; tone: "green" | "amber" | "slate" | "red" } {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
      return { label: "Đã duyệt / Sẵn sàng", tone: "green" };
    case "PENDINGAPPROVAL":
    case "PENDING_APPROVAL":
      return { label: "Chờ duyệt", tone: "amber" };
    case "DRAFT":
      return { label: "Bản nháp", tone: "slate" };
    case "INACTIVE":
    case "REJECTED":
      return { label: "Từ chối / Tạm dừng", tone: "red" };
    default:
      return { label: status || "Chưa xác định", tone: "slate" };
  }
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(date)
    : "—";
}

export function SellerAuctionProductsScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawPage = searchParams.get("page");
  const requestedPageSize = Number(searchParams.get("pageSize"));
  const pageSize = [10, 30, 50].includes(requestedPageSize) ? requestedPageSize : 10;
  const page = useMemo(() => {
    if (rawPage && !isNaN(Number(rawPage)) && Number(rawPage) >= 1) {
      return Number(rawPage);
    }
    return 1;
  }, [rawPage]);

  const [q, setQ] = useState(searchParams.get("keyword") ?? "");
  const [keyword, setKeyword] = useState(searchParams.get("keyword") ?? "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<null | { kind: "lock" | "delete"; item: SellerAuctionProductItem }>(null);
  const [confirmError, setConfirmError] = useState<unknown>(null);
  const { showToast } = useToast();

  const prevQRef = useRef(q);

  const resource = useApiResource(
    `seller-auction-products:${page}:${pageSize}:${keyword}:${statusFilter}`,
    (signal) =>
      catalogService.getSellerAuctionProducts(
        { page, pageSize, keyword: keyword || undefined, status: statusFilter || undefined },
        signal,
      ).then((res) => res.data),
  );

  const handleLockAuctionProduct = (item: SellerAuctionProductItem) => {
    setConfirmError(null);
    setConfirmTarget({ kind: "lock", item });
  };

  const handleSubmitAuctionProduct = async (item: SellerAuctionProductItem) => {
    setActionBusyId(item.productId);
    setActionError("");
    try {
      await sellerCatalogService.changeStatus(item.productId, "PENDING_APPROVAL");
      showToast(`Đã gửi duyệt sản phẩm đấu giá "${item.name}".`, "success");
      resource.reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Không gửi duyệt được sản phẩm đấu giá.";
      setActionError(message);
      showToast(message, "error");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteAuctionProduct = (item: SellerAuctionProductItem) => {
    setConfirmError(null);
    setConfirmTarget({ kind: "delete", item });
  };

  const runConfirmTarget = async () => {
    if (!confirmTarget || actionBusyId) return;
    const { kind, item } = confirmTarget;
    setActionBusyId(item.productId);
    setConfirmError(null);
    setActionError("");
    try {
      if (kind === "lock") {
        await sellerCatalogService.changeStatus(item.productId, "INACTIVE");
        showToast(`Đã khóa sản phẩm đấu giá "${item.name}".`, "success");
      } else {
        await sellerCatalogService.deleteProduct(item.productId);
        showToast(`Đã xóa sản phẩm đấu giá "${item.name}".`, "success");
      }
      setConfirmTarget(null);
      resource.reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : (kind === "lock" ? "Không khóa được sản phẩm đấu giá." : "Không xóa được sản phẩm đấu giá.");
      setConfirmError(cause);
      setActionError(message);
      showToast(message, "error");
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePageChange = useCallback(
    (newPage: number) => {
      const currentParams = new URLSearchParams(searchParams.toString());
      currentParams.set("page", String(newPage));
      router.push(`${ROUTES.seller.auctionProducts}?${currentParams.toString()}`);
    },
    [searchParams, router],
  );

  useEffect(() => {
    if (prevQRef.current === q) return;
    prevQRef.current = q;

    const timer = setTimeout(() => {
      setKeyword(q.trim());
      const currentParams = new URLSearchParams(searchParams.toString());
      if (q.trim()) currentParams.set("keyword", q.trim());
      else currentParams.delete("keyword");
      currentParams.set("page", "1");
      router.replace(`${ROUTES.seller.auctionProducts}?${currentParams.toString()}`);
    }, q.trim() ? 350 : 0);
    return () => clearTimeout(timer);
  }, [q, searchParams, router]);

  const handleStatusChange = (newStatus: string) => {
    setStatusFilter(newStatus);
    const currentParams = new URLSearchParams(searchParams.toString());
    if (newStatus) currentParams.set("status", newStatus);
    else currentParams.delete("status");
    currentParams.set("page", "1");
    router.push(`${ROUTES.seller.auctionProducts}?${currentParams.toString()}`);
  };

  const handleClear = () => {
    setQ("");
    setKeyword("");
    const currentParams = new URLSearchParams(searchParams.toString());
    currentParams.delete("keyword");
    currentParams.set("page", "1");
    router.push(`${ROUTES.seller.auctionProducts}?${currentParams.toString()}`);
  };

  const totalPages = resource.data?.pagination?.totalPages ?? 1;

  return (
    <>
      <PageHeading
        overline="Kênh người bán"
        title="Quản lý sản phẩm đấu giá"
        description="Xem danh sách, kiểm tra trạng thái kiểm duyệt của Staff và tạo phiên đấu giá cho sản phẩm đã duyệt."
      />

      <SectionHeading
        title="Danh sách sản phẩm đấu giá"
        action={
          <div className="action-row">
            <ButtonLink href={ROUTES.seller.newAuctionProduct}>
              <Icon name="plus" size={17} /> Tạo sản phẩm đấu giá
            </ButtonLink>
            <ButtonLink href={ROUTES.seller.auctions} variant="secondary">
              Xem các phiên đấu giá
            </ButtonLink>
          </div>
        }
      />

      <Card className="seller-products-list">
        <div className="toolbar seller-products-search seller-ap-toolbar">
          <div className="seller-ap-search">
            <input
              className={`field${q ? " has-clear" : ""}`}
              placeholder="Tìm theo tên sản phẩm, thương hiệu..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button
                type="button"
                onClick={handleClear}
                className="seller-ap-clear"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                ✕
              </button>
            )}
          </div>

          <div className="seller-ap-status">
            <select
              className="select-field"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Trạng thái"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Active">Đã duyệt (Sẵn sàng tạo phiên)</option>
              <option value="PendingApproval">Chờ Staff duyệt</option>
              <option value="Draft">Bản nháp</option>
              <option value="Inactive">Bị từ chối / Tạm dừng</option>
            </select>
          </div>
        </div>

        {resource.error && (
          <ErrorState
            title="Không tải được danh sách sản phẩm đấu giá"
            cause={resource.error}
            onRetry={resource.reload}
          />
        )}
        {actionError && <p role="alert" className="notice">{actionError}</p>}

        {resource.loading && !resource.data && <LoadingState label="Đang tải danh sách sản phẩm đấu giá…" />}

        {resource.data?.items && resource.data.items.length > 0 ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="seller-ap-image-column">Ảnh</th>
                    <th>Tên sản phẩm</th>
                    <th>Mã SKU</th>
                    <th>Thương hiệu</th>
                    <th>Trạng thái</th>
                    <th>Ngày tạo</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {resource.data.items.map((item: SellerAuctionProductItem) => {
                    const st = auctionProductStatus(item.status);
                    const isApproved = item.status?.toUpperCase() === "ACTIVE";

                    return (
                      <tr key={item.productId}>
                        <td>
                          {item.primaryImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.primaryImageUrl}
                              alt={item.name}
                              className="seller-ap-thumb"
                            />
                          ) : (
                            <div className="seller-ap-thumb">
                              <Icon name="package" size={20} />
                            </div>
                          )}
                        </td>
                        <td>
                          <Link
                            href={ROUTES.seller.auctionProduct(item.productId)}
                            className="seller-ap-name"
                          >
                            <TruncatedText text={item.name} maxWidth={280} />
                          </Link>
                        </td>
                        <td>
                          <code className="mono seller-ap-code">
                            {item.skuCode}
                          </code>
                        </td>
                        <td>{item.brand || "—"}</td>
                        <td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td className="tabular-nums">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="text-right">
                          {(() => {
                            const statusKey = (item.status ?? "").toUpperCase().replace(/[^A-Z]/g, "");
                            const isBusy = actionBusyId === item.productId;
                            const canLock = statusKey === "ACTIVE";
                            const canSubmit = statusKey === "DRAFT" || statusKey === "INACTIVE";
                            const canDelete = !["BANNED", "INAUCTION", "AUCTIONED"].includes(statusKey);

                            return (
                              <RowActionsMenu
                                ariaLabel={`Thao tác sản phẩm đấu giá ${item.name}`}
                                primary={
                                  isApproved
                                    ? {
                                        label: "+ Tạo phiên",
                                        href: `${ROUTES.seller.newAuction}?productId=${encodeURIComponent(item.productId)}`,
                                        variant: "primary",
                                      }
                                    : {
                                        label: "Chi tiết",
                                        href: ROUTES.seller.auctionProduct(item.productId),
                                        variant: "secondary",
                                      }
                                }
                                items={[
                                  ...(isApproved
                                    ? [{ label: "Xem chi tiết", href: ROUTES.seller.auctionProduct(item.productId) }]
                                    : []),
                                  ...(canLock
                                    ? [
                                        {
                                          label: isBusy ? "Đang xử lý…" : "Khóa sản phẩm",
                                          disabled: isBusy,
                                          onClick: () => void handleLockAuctionProduct(item),
                                        },
                                      ]
                                    : canSubmit
                                      ? [
                                          {
                                            label: isBusy ? "Đang xử lý…" : "Gửi duyệt mở bán",
                                            disabled: isBusy,
                                            onClick: () => void handleSubmitAuctionProduct(item),
                                          },
                                        ]
                                      : []),
                                  ...(canDelete
                                    ? [
                                        {
                                          label: isBusy ? "Đang xử lý…" : "Xóa sản phẩm",
                                          danger: true,
                                          dividerBefore: true,
                                          disabled: isBusy,
                                          onClick: () => void handleDeleteAuctionProduct(item),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {resource.data && <AdminPagination page={page} pageSize={pageSize} totalItems={resource.data.pagination.totalCount} totalPages={totalPages} onPageChange={handlePageChange} onPageSizeChange={(size) => {
              const params = new URLSearchParams(searchParams.toString());
              params.set("page", "1");
              params.set("pageSize", String(size));
              router.push(`${ROUTES.seller.auctionProducts}?${params.toString()}`);
            }} loading={resource.loading} itemLabel="sản phẩm đấu giá" />}
          </>
        ) : (
          !resource.loading &&
          !resource.error && (
            <div className="seller-ap-empty">
              <NoData
                title={
                  keyword || statusFilter
                    ? "Không tìm thấy sản phẩm đấu giá nào khớp với bộ lọc."
                    : "Chưa có sản phẩm đấu giá nào."
                }
              />
              {!keyword && !statusFilter && (
                <div>
                  <ButtonLink href={ROUTES.seller.newAuctionProduct}>
                    <Icon name="plus" size={16} /> Tạo sản phẩm đấu giá mới
                  </ButtonLink>
                </div>
              )}
            </div>
          )
        )}
      </Card>
      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget?.kind === "delete" ? "Xóa sản phẩm đấu giá?" : "Khóa sản phẩm đấu giá?"}
        confirmLabel={confirmTarget?.kind === "delete" ? "Xóa sản phẩm" : "Khóa sản phẩm"}
        tone={confirmTarget?.kind === "delete" ? "danger" : "default"}
        busy={Boolean(confirmTarget && actionBusyId === confirmTarget.item.productId)}
        error={confirmError}
        onConfirm={() => void runConfirmTarget()}
        onClose={() => { if (!actionBusyId) setConfirmTarget(null); }}
      >
        <p>
          {confirmTarget?.kind === "delete"
            ? `Xóa sản phẩm đấu giá "${confirmTarget.item.name}"? Thao tác sẽ ẩn sản phẩm khỏi sàn.`
            : `Khóa (tạm ngừng) sản phẩm đấu giá "${confirmTarget?.item.name ?? ""}"?`}
        </p>
      </ConfirmDialog>
    </>
  );
}

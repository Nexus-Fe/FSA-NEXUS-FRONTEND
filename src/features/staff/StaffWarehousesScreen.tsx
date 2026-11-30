"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdminPagination,
  Badge,
  ButtonLink,
  Card,
  NoData,
  PageHeading,
  TruncatedText,
} from "@/components/ui/Primitives";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Icon } from "@/components/ui/Icon";
import { ROUTES } from "@/constants/routes";
import { api, unwrap, type ApiResponse } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { sellerRegistrationsService, type SellerRegistration } from "./services/seller-registrations.service";

export type WarehouseItem = {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  contactPhone?: string | null;
  provinceName?: string | null;
  districtId?: number | null;
  wardCode?: string | null;
  ghnShopId?: number | null;
  isDisabled: boolean;
  sellerId?: string | null;
  provinceId?: number | null;
};

type WarehousePage = {
  items: WarehouseItem[];
  pagination: {
    pageIndex: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasPreviousPage?: boolean;
    hasNextPage: boolean;
  };
};

const PROVINCES = [
  { value: "", label: "Tất cả khu vực" },
  { value: "Hồ Chí Minh", label: "TP. Hồ Chí Minh" },
  { value: "Hà Nội", label: "Hà Nội" },
  { value: "Đà Nẵng", label: "Đà Nẵng" },
  { value: "Bình Dương", label: "Bình Dương" },
  { value: "Đồng Nai", label: "Đồng Nai" },
  { value: "Hải Phòng", label: "Hải Phòng" },
  { value: "Cần Thơ", label: "Cần Thơ" },
];

export function StaffWarehousesScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawPage = searchParams.get("page");
  const page = useMemo(() => {
    if (rawPage && !isNaN(Number(rawPage)) && Number(rawPage) >= 1) return Number(rawPage);
    return 1;
  }, [rawPage]);

  const [q, setQ] = useState(searchParams.get("keyword") ?? "");
  const [keyword, setKeyword] = useState(searchParams.get("keyword") ?? "");
  const [provinceFilter, setProvinceFilter] = useState(searchParams.get("province") ?? "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "");
  const [pageSize, setPageSize] = useState(10);

  const prevQRef = useRef(q);

  // Fetch all seller registrations for shop name and applicant mapping
  const sellersResource = useApiResource("staff-warehouse-sellers", (signal) =>
    sellerRegistrationsService.list({ page: 1, limit: 100, status: "" }, signal),
  );

  const sellerMap = useMemo(() => {
    const map = new Map<string, SellerRegistration>();
    for (const s of sellersResource.data?.items ?? []) {
      if (s.userId) map.set(s.userId.toLowerCase(), s);
      if (s.registrationId) map.set(s.registrationId.toLowerCase(), s);
    }
    return map;
  }, [sellersResource.data]);

  const isActiveParam = statusFilter === "active" ? "true" : statusFilter === "inactive" ? "false" : undefined;

  const resource = useApiResource(
    `staff-warehouses:${page}:${pageSize}:${keyword}:${provinceFilter}:${statusFilter}`,
    async (signal) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (keyword.trim()) params.set("keyword", keyword.trim());
      if (provinceFilter) params.set("provinceName", provinceFilter);
      if (isActiveParam !== undefined) params.set("isActive", isActiveParam);

      const res = await api.get<ApiResponse<WarehousePage> | WarehousePage>(
        `/api/v1/warehouses?${params.toString()}`,
        { signal },
      );
      return unwrap(res);
    },
  );

  const handlePageChange = useCallback(
    (newPage: number) => {
      const currentParams = new URLSearchParams(searchParams.toString());
      currentParams.set("page", String(newPage));
      router.push(`${ROUTES.staff.warehouses}?${currentParams.toString()}`);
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
      router.replace(`${ROUTES.staff.warehouses}?${currentParams.toString()}`);
    }, q.trim() ? 350 : 0);
    return () => clearTimeout(timer);
  }, [q, searchParams, router]);

  const handleFilterChange = (prov: string, st: string) => {
    setProvinceFilter(prov);
    setStatusFilter(st);
    const currentParams = new URLSearchParams(searchParams.toString());
    if (prov) currentParams.set("province", prov);
    else currentParams.delete("province");
    if (st) currentParams.set("status", st);
    else currentParams.delete("status");
    currentParams.set("page", "1");
    router.push(`${ROUTES.staff.warehouses}?${currentParams.toString()}`);
  };

  const handleClear = () => {
    setQ("");
    setKeyword("");
    setProvinceFilter("");
    setStatusFilter("");
    router.push(ROUTES.staff.warehouses);
  };

  const rawItems = resource.data?.items;

  // Filter warehouses in memory by shop name or seller name if keyword is provided and matched seller
  const displayItems = useMemo(() => {
    const list = rawItems ?? [];
    if (!keyword.trim()) return list;
    const kw = keyword.trim().toLowerCase();
    return list.filter((w) => {
      const matchBasic =
        w.name.toLowerCase().includes(kw) ||
        w.code.toLowerCase().includes(kw) ||
        (w.address && w.address.toLowerCase().includes(kw));
      if (matchBasic) return true;

      if (w.sellerId) {
        const seller = sellerMap.get(w.sellerId.toLowerCase());
        if (seller) {
          return (
            (seller.shopName && seller.shopName.toLowerCase().includes(kw)) ||
            (seller.applicantName && seller.applicantName.toLowerCase().includes(kw))
          );
        }
      }
      return false;
    });
  }, [rawItems, keyword, sellerMap]);

  return (
    <>
      <PageHeading
        overline="Nghiệp vụ Staff · Gian hàng & Sản phẩm"
        title="Quản lý kho bãi toàn sàn"
        description="Theo dõi toàn bộ kho hàng đăng ký của các gian hàng trên sàn với đầy đủ các trạng thái, hỗ trợ lọc theo khu vực và tìm kiếm theo tên shop, người bán."
        action={
          <div className="action-row">
            <ButtonLink href="/staff/sellers" variant="secondary">
              Duyệt người bán
            </ButtonLink>
            <ButtonLink href="/staff/product-moderation" variant="secondary">
              Quản lý sản phẩm
            </ButtonLink>
          </div>
        }
      />

      <Card className="card-pad" style={{ marginBottom: 16 }}>
        <div
          className="toolbar"
          style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}
        >
          <div style={{ position: "relative", flex: 1, minWidth: "240px", display: "flex", alignItems: "center" }}>
            <input
              className="field"
              placeholder="Tìm theo tên kho, tên shop, tên người bán, địa chỉ..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ width: "100%", paddingRight: q ? 32 : undefined }}
            />
            {q && (
              <button
                type="button"
                onClick={handleClear}
                style={{
                  position: "absolute",
                  right: 8,
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--muted)",
                  padding: "4px 8px",
                  display: "flex",
                  alignItems: "center",
                  fontSize: 14,
                }}
                aria-label="Xóa từ khóa"
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ minWidth: "180px" }}>
            <select
              className="select-field"
              value={provinceFilter}
              onChange={(e) => handleFilterChange(e.target.value, statusFilter)}
              style={{ width: "100%" }}
            >
              {PROVINCES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ minWidth: "170px" }}>
            <select
              className="select-field"
              value={statusFilter}
              onChange={(e) => handleFilterChange(provinceFilter, e.target.value)}
              style={{ width: "100%" }}
            >
              <option value="">Tất cả trạng thái kho</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Tạm dừng / Vô hiệu hóa</option>
            </select>
          </div>

          {(keyword || provinceFilter || statusFilter) && (
            <button type="button" className="button button-secondary" onClick={handleClear}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      </Card>

      <Card>
        {resource.error && (
          <p role="alert" className="notice">
            {resource.error.message}
          </p>
        )}

        {resource.loading && !resource.data ? (
          <TableSkeleton rows={5} cols={7} label="Đang tải danh sách kho bãi…" />
        ) : displayItems.length > 0 ? (
          <>
            <div className="table-scroll">
              <table className="data-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ width: 110 }}>Mã kho</th>
                    <th style={{ width: "20%" }}>Tên kho</th>
                    <th style={{ width: "20%" }}>Gian hàng / Người bán</th>
                    <th style={{ width: "16%" }}>Khu vực / Tỉnh thành</th>
                    <th style={{ width: "20%" }}>Địa chỉ lấy hàng</th>
                    <th style={{ width: 120 }}>Trạng thái</th>
                    <th style={{ width: 110, textAlign: "right" }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {displayItems.map((w) => {
                    const seller = w.sellerId ? sellerMap.get(w.sellerId.toLowerCase()) : null;
                    const isActive = !w.isDisabled;

                    return (
                      <tr key={w.id}>
                        <td>
                          <code className="mono" style={{ fontSize: 13, background: "var(--surface-muted, #f3f4f6)", padding: "2px 6px", borderRadius: 4 }}>
                            {w.code}
                          </code>
                          {w.ghnShopId ? (
                            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                              GHN: {w.ghnShopId}
                            </div>
                          ) : null}
                        </td>
                        <td>
                          <strong>
                            <TruncatedText text={w.name} label="Tên kho" maxWidth={220} />
                          </strong>
                          {w.contactPhone && (
                            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                              📞 {w.contactPhone}
                            </div>
                          )}
                        </td>
                        <td>
                          {w.sellerId ? (
                            <div>
                              <Link
                                href={`/staff/sellers/${w.sellerId}`}
                                style={{ color: "var(--primary)", fontWeight: 600, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 4 }}
                                title="Bấm để xem hồ sơ gian hàng người bán"
                              >
                                <Icon name="store" size={13} />
                                <TruncatedText text={seller?.shopName || "Gian hàng người bán"} label="Tên shop" maxWidth={180} />
                              </Link>
                              {seller?.applicantName && (
                                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                                  Chủ kho: {seller.applicantName}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: "var(--muted)" }}>Kho hệ thống</span>
                          )}
                        </td>
                        <td>
                          <strong>{w.provinceName || "—"}</strong>
                          {w.districtId ? (
                            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                              Quận/Huyện ID: {w.districtId}
                            </div>
                          ) : null}
                        </td>
                        <td style={{ fontSize: 13, lineHeight: 1.4 }}>
                          <TruncatedText text={w.address || "—"} label="Địa chỉ lấy hàng" maxWidth={240} />
                        </td>
                        <td>
                          <Badge tone={isActive ? "green" : "slate"}>
                            {isActive ? "Đang hoạt động" : "Tạm dừng"}
                          </Badge>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {w.sellerId ? (
                            <ButtonLink
                              href={`/staff/sellers/${w.sellerId}`}
                              variant="secondary"
                              small
                            >
                              Xem Shop
                            </ButtonLink>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {resource.data && (
              <div style={{ marginTop: 16 }}>
                <AdminPagination
                  page={page}
                  pageSize={resource.data?.pagination?.pageSize ?? pageSize}
                  totalItems={resource.data?.pagination?.totalCount ?? 0}
                  loading={resource.loading}
                  onPageChange={handlePageChange}
                  onPageSizeChange={(size) => { handlePageChange(1); setPageSize(size); }}
                  itemLabel="kho hàng"
                />
              </div>
            )}
          </>
        ) : (
          !resource.loading &&
          !resource.error && (
            <NoData
              title={
                keyword || provinceFilter || statusFilter
                  ? "Không có kho hàng nào phù hợp với bộ lọc"
                  : "Chưa có kho hàng nào được đăng ký trên hệ thống"
              }
            />
          )
        )}
      </Card>
    </>
  );
}

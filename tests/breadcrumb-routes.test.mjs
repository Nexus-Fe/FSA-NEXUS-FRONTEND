import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveBreadcrumbs } from "../src/components/layout/breadcrumb-routes.ts";

const id = "7f44fdc1-6947-4f1f-a51f-a07f903e5465";

test("the marketplace leaves dynamic product and shop breadcrumbs to their screens", () => {
  assert.equal(resolveBreadcrumbs("/"), null);
  assert.equal(resolveBreadcrumbs(`/catalog/${id}`), null);
  assert.equal(resolveBreadcrumbs(`/shops/${id}`), null);
  assert.deepEqual(resolveBreadcrumbs("/auctions").map(({ label }) => label), ["Trang chủ", "Đấu giá trực tiếp"]);
  assert.deepEqual(resolveBreadcrumbs("/buyer/checkout").map(({ href }) => href), ["/", "/buyer/cart", "/buyer/checkout"]);
});

test("buyer deep links keep real parents and meaningful labels", () => {
  const orderPath = `/buyer/orders/${id}`;
  const subOrderPath = `${orderPath}/sub-orders/${id}`;
  assert.deepEqual(resolveBreadcrumbs(subOrderPath).map(({ href }) => href), ["/", "/buyer/orders", orderPath, subOrderPath]);
  assert.equal(resolveBreadcrumbs(subOrderPath).at(-1).label, "Chi tiết đơn con");
  const lookup = `/buyer/orders/by-sub/${id}`;
  assert.deepEqual(resolveBreadcrumbs(lookup).map(({ href }) => href), ["/", "/buyer/orders", lookup]);
});

test("seller, staff and admin use their own landing pages and deep route labels", () => {
  const edit = resolveBreadcrumbs(`/seller/auctions/${id}/edit`, true);
  assert.deepEqual(edit.map(({ label }) => label), ["Kênh người bán", "Phiên đấu giá", "Chi tiết phiên đấu giá", "Chỉnh sửa"]);
  for (const role of ["admin", "staff"]) {
    const deposits = resolveBreadcrumbs(`/${role}/auctions/${id}/deposits`, true);
    assert.equal(deposits[0].href, role === "admin" ? "/admin/overview" : "/staff/auctions");
    assert.equal(deposits.at(-2).href, `/${role}/auctions/${id}`);
    assert.equal(deposits.at(-1).label, "Tiền cọc của phiên");
    assert.equal(resolveBreadcrumbs(`/${role}/users/${id}/auction-violations`, true).at(-1).label, "Vi phạm đấu giá");
  }
});

import { ROUTES } from "@/constants/routes";

const labels: Record<string, string> = {
  "/catalog": "Sản phẩm", "/shops": "Gian hàng", "/auctions": "Đấu giá trực tiếp",
  "/buyer/cart": "Giỏ hàng", "/buyer/checkout": "Thông tin giao hàng",
  "/buyer/orders": "Đơn mua", "/buyer/refunds": "Hoàn tiền", "/buyer/wallet/top-ups": "Lịch sử nạp tiền", "/buyer/notifications": "Thông báo", "/buyer/auctions": "Đấu giá của tôi", "/buyer/auction-orders": "Đơn hàng đấu giá", "/buyer/deposits": "Cọc của tôi", "/buyer/watchlist": "Theo dõi phiên", "/buyer/wallet": "Ví của tôi",
  "/buyer/wallet/top-up": "Nạp tiền", "/buyer/reputation": "Uy tín của tôi", "/buyer/reports": "Báo cáo", "/buyer/become-seller": "Đăng ký bán hàng",
  "/buyer/wallet/transfer": "Chuyển tiền", "/buyer/wallet/top-up/result": "Kết quả nạp tiền", "/payments/success": "Thanh toán thành công", "/payments/cancel": "Đã hủy thanh toán",
  "/buyer/payment": "Thanh toán", "/buyer/payment/result": "Kết quả thanh toán",
  "/seller": "Kênh người bán", "/seller/products": "Quản lý sản phẩm", "/seller/products/new": "Tạo sản phẩm", "/seller/products/auction/new": "Tạo sản phẩm đấu giá", "/seller/products/auctions": "Sản phẩm đấu giá",
  "/seller/shop": "Hồ sơ gian hàng", "/seller/shop-management": "Quản lý gian hàng", "/seller/notifications": "Thông báo", "/seller/inventory": "Quản lý kho", "/seller/orders": "Đơn bán",
  "/seller/shipments": "Vận chuyển", "/seller/refunds": "Hoàn tiền", "/seller/auctions": "Phiên đấu giá", "/seller/auctions/new": "Tạo phiên đấu giá", "/seller/auction-orders": "Đơn đấu giá",
  "/seller/wallet": "Doanh thu & ví", "/seller/withdrawals": "Yêu cầu rút tiền", "/seller/reviews": "Đánh giá & uy tín", "/seller/coupons": "Mã giảm giá",
  "/staff": "Vận hành sàn", "/staff/auctions": "Giám sát đấu giá", "/staff/auction-ops": "Vận hành đấu giá", "/staff/sellers": "Duyệt người bán",
  "/staff/product-moderation": "Quản lý sản phẩm", "/staff/warehouses": "Quản lý kho", "/staff/product-reports": "Báo cáo sản phẩm", "/staff/product-reviews": "Kiểm duyệt đánh giá", "/staff/withdrawals": "Duyệt rút tiền",
  "/staff/reports": "Khiếu nại & Vi phạm", "/staff/refunds": "Hoàn tiền", "/staff/notification-center": "Trung tâm thông báo", "/staff/penalties": "Xử phạt vi phạm",
  "/staff/transactions/discrepancies": "Đối soát giao dịch",
  "/admin": "Quản trị hệ thống", "/admin/overview": "Tổng quan hệ thống", "/admin/users": "Tài khoản & Phân quyền", "/admin/roles": "Phân quyền & vai trò",
  "/admin/sellers": "Duyệt người bán", "/admin/penalties": "Xử phạt vi phạm", "/admin/categories": "Danh mục sản phẩm", "/admin/product-moderation": "Duyệt sản phẩm",
  "/admin/reports": "Khiếu nại & Vi phạm", "/admin/product-reports": "Báo cáo sản phẩm", "/admin/product-reviews": "Kiểm duyệt đánh giá",
  "/admin/ledger": "Điều chỉnh số dư ví", "/admin/withdrawals": "Duyệt rút tiền", "/admin/ledger/transactions": "Sổ giao dịch", "/admin/ledger/balances": "Đối soát số dư ví", "/admin/reconciliation": "Đối soát tiền", "/admin/ledger/journal": "Sổ bóng",
  "/admin/wallet-tools": "Công cụ ví", "/admin/platform-fee": "Phí nền tảng", "/admin/subsidy-budgets": "Ngân sách trợ giá",
  "/admin/auctions": "Phiên đấu giá", "/admin/auction-products": "Sản phẩm đấu giá", "/admin/auction-ops": "Vận hành đấu giá", "/admin/auction-configs": "Cài đặt đấu giá", "/admin/auction-configs/deposit-policy": "Chính sách đặt cọc", "/admin/auction-settlements": "Quyết toán đấu giá",
  "/admin/coupons": "Mã giảm giá", "/admin/refunds": "Hoàn tiền", "/admin/shipments": "Vận đơn & Giả lập GHN", "/admin/sub-orders": "Đơn hàng con & Doanh thu",
  "/admin/configs": "Cài đặt hệ thống", "/admin/notifications": "Nhật ký & Thông báo", "/admin/notification-center": "Trung tâm thông báo",
  "/admin/audit-logs": "Nhật ký kiểm toán", "/admin/security-alerts": "Cảnh báo bảo mật", "/admin/system-health": "Sức khỏe hệ thống",
  "/account/profile": "Hồ sơ cá nhân", "/account/addresses": "Sổ địa chỉ", "/account/change-password": "Đổi mật khẩu", "/account/sessions": "Phiên đăng nhập", "/account/notification-preferences": "Tuỳ chọn thông báo", "/account/seller-documents": "Giấy tờ đăng ký bán hàng",
};

const terminalLabels: Record<string, string> = {
  edit: "Chỉnh sửa", recreate: "Tạo lại", result: "Kết quả", payment: "Thanh toán", review: "Đánh giá",
};

const dynamicLabels: Array<[RegExp, string]> = [
  [/^\/auctions\/[^/]+$/, "Chi tiết phiên đấu giá"],
  [/^\/buyer\/orders\/(?:by-sub\/[^/]+|(?!by-sub$)[^/]+)$/, "Chi tiết đơn mua"],
  [/^\/buyer\/orders\/[^/]+\/sub-orders\/[^/]+$/, "Chi tiết đơn con"],
  [/^\/buyer\/wallet\/top-ups\/[^/]+$/, "Chi tiết nạp tiền"],
  [/^\/seller\/auctions\/[^/]+$/, "Chi tiết phiên đấu giá"],
  [/^\/seller\/products\/(?:auctions\/)?[^/]+$/, "Chi tiết sản phẩm"],
  [/^\/seller\/orders\/[^/]+$/, "Chi tiết đơn bán"],
  [/^\/seller\/auction-orders\/[^/]+$/, "Chi tiết đơn đấu giá"],
  [/^\/seller\/shipments\/[^/]+$/, "Chi tiết vận đơn"],
  [/^\/(admin|staff)\/auctions\/[^/]+$/, "Chi tiết phiên đấu giá"],
  [/^\/(admin|staff)\/auctions\/[^/]+\/deposits$/, "Tiền cọc của phiên"],
  [/^\/(admin|staff)\/sellers\/[^/]+$/, "Hồ sơ người bán"],
  [/^\/(admin|staff)\/users\/[^/]+\/auction-violations$/, "Vi phạm đấu giá"],
];

export type BreadcrumbItem = { href: string; label: string };

/** Pages that follow another page of the buying flow list it before themselves. */
const flowParents: Record<string, string[]> = {
  [ROUTES.buyer.checkout]: [ROUTES.buyer.cart],
  [ROUTES.buyer.paymentResult]: [ROUTES.buyer.cart, ROUTES.buyer.checkout],
  [ROUTES.seller.newAuctionProduct]: [ROUTES.seller.auctionProducts],
  [ROUTES.admin.ledgerTransactions]: [],
  [ROUTES.admin.ledgerBalances]: [],
  [ROUTES.admin.ledgerJournal]: [],
};

export function resolveBreadcrumbs(pathname: string | null | undefined, portal = false): BreadcrumbItem[] | null {
  if (!pathname || pathname === "/" || pathname.startsWith("/catalog/") || pathname.startsWith("/shops/")) return null;

  const pieces = pathname.split("/").filter(Boolean);
  const root = portal ? `/${pieces[0]}` : ROUTES.home;
  const rootLabel = portal ? labels[root] : "Trang chủ";
  if (!rootLabel) return null;

  const rootHref = portal ? ({ seller: ROUTES.seller.products, staff: ROUTES.staff.auctions, admin: ROUTES.admin.overview }[pieces[0]] ?? root) : root;
  const crumbs: BreadcrumbItem[] = [{ href: rootHref, label: rootLabel }];
  const start = portal ? 2 : 1;
  const parents = flowParents[pathname];
  if (parents) {
    for (const href of [...parents, pathname]) {
      const label = labels[href];
      if (label && crumbs[crumbs.length - 1]?.href !== href) {
        crumbs.push({ href, label });
      }
    }
  }
  for (let index = start; !parents && index <= pieces.length; index++) {
    const href = `/${pieces.slice(0, index).join("/")}`;
    const label = labels[href] ?? dynamicLabels.find(([pattern]) => pattern.test(href))?.[1] ?? (index === pieces.length ? terminalLabels[pieces[index - 1]] ?? "Chi tiết" : undefined);
    if (!label) continue;
    if (crumbs.length === 1 && crumbs[0].href === href) {
      crumbs[0] = { href, label };
    } else if (crumbs[crumbs.length - 1]?.href !== href) {
      crumbs.push({ href, label });
    }
  }
  if (crumbs.length < 2) return null;
  return crumbs;
}

# Kế hoạch Hiển thị Phí sàn (%) ở Quản lý Đơn Seller & Chuông Thông báo Riêng cho Portal (Nexus-Fe)

> **Vị trí lưu trữ:** `.agents/plans/2026-11-29_2115-plan-seller-fee-percent-and-portal-bell.md`
> **Trạng thái:** Hoàn thành (Đã kiểm chứng `typecheck`, `lint`, `build`, `test:session`, `gitnexus detect-changes`)

- ⏱️ **Thời gian lập:** Chủ Nhật, 29/11/2026, 21:15 (UTC+7)
- ⏱️ **Thời gian cập nhật:** Chủ Nhật, 29/11/2026, 21:24 (UTC+7)

---

## 1. Mục tiêu (Objective)
1. **Quản lý đơn hàng Seller (`SellerOrdersScreen` & `SellerOrderDetailScreen`)**:
   - Hiển thị thêm dòng **Phí sàn** (nhẹ, chữ nhỏ màu mờ `--muted`) ở danh sách đơn bán (`/seller/orders`) và kèm **phần trăm phí sàn** mờ `(x%)` ở cả danh sách đơn lẫn chi tiết đơn bán (`/seller/orders/[id]`).
2. **Tách chuông thông báo riêng cho Seller, Admin, Staff (`PortalAccountMenu`, `NotificationBell`, `globals.css`)**:
   - Xóa mục `Thông báo` khỏi dropdown menu khi bấm vào profile (`AccountMenu`) và bỏ số unread badge trên nút profile.
   - Đặt `<NotificationBell portal />` độc lập **kế bên phải** nút profile cho cả 3 phân hệ **Seller, Admin, Staff**, **không có viền**, có badge số thông báo chưa đọc ngay trên chuông.
   - Đảm bảo popover thông báo mở lên phía trên / sang phải sidebar không bị cắt (`overflow: visible` trên `.portal-sidebar`), và tương thích mobile menu.

---

## 2. Context & Files cần đọc
- `src/features/seller/services/seller-orders.service.ts`
- `src/features/seller/SellerScreens.tsx`
- `src/components/layout/Shells.tsx`
- `src/features/notification/NotificationBell.tsx`
- `src/features/notification/NotificationBell.css`
- `src/styles/globals.css`

---

## 3. Phân tích rủi ro & Phạm vi ảnh hưởng (Impact Analysis)
- Kết quả GitNexus `impact`:
  - `PortalAccountMenu`: `risk: HIGH` (ảnh hưởng chung cả `AdminLayout`, `SellerLayout`, `StaffLayout` qua `PortalShell`).
  - `NotificationBell`: `risk: LOW` (chỉ gọi từ `BuyerShell` và sắp thêm ở `PortalAccountMenu`).
- Giữ nguyên hành vi của `NotificationBell` ở `BuyerShell`; tách style riêng qua class `.notification-bell-portal`.

---

## 4. Checklist các bước thực hiện (Step-by-Step Implementation)
- [x] **Bước 1:** Cập nhật `src/features/seller/services/seller-orders.service.ts` và `src/features/seller/SellerScreens.tsx`:
  - Bổ sung optional fields `platformFeeAmount?`, `platformFeePercent?` vào `SubOrderFinancialBreakdown` và `SellerSubOrderSummary`.
  - Hiển thị phí sàn + `%` mờ (`opacity` thấp, `--muted`) ở `SellerOrdersScreen` và `SellerOrderDetailScreen`.
- [x] **Bước 2:** Cập nhật `src/features/notification/NotificationBell.tsx` và `src/features/notification/NotificationBell.css`:
  - Cho phép `href?: string` và `showActions?: boolean` (để Admin/Staff dùng chuông cá nhân mà không hiện link sai phân hệ).
  - Thêm style `.notification-bell-portal` không viền (`border: 0; box-shadow: none; background: transparent;`) và định vị popover mở ra cạnh phải sidebar.
- [x] **Bước 3:** Cập nhật `src/components/layout/Shells.tsx` (`PortalAccountMenu`) và `src/styles/globals.css`:
  - Gỡ `Thông báo` khỏi `portalItems` và gỡ `unreadBadge` khỏi `<AccountMenu />`.
  - Bọc `<AccountMenu />` + `<NotificationBell portal ... />` trong `.portal-account-row` cho tất cả Seller, Admin, Staff.
  - Đổi `.portal-sidebar` sang `overflow: visible` để popover không bị cắt.
- [x] **Bước 4:** Kiểm chứng `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:session` và `gitnexus detect-changes`.

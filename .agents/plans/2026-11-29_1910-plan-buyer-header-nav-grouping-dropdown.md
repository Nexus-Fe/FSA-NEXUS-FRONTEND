# Kế hoạch Gom nhóm Thanh Điều hướng Buyer & Sửa Lỗi Hover Dropdown (Nexus-Fe)

> **Vị trí lưu trữ:** `.agents/plans/2026-11-29_1910-plan-buyer-header-nav-grouping-dropdown.md`
> **Trạng thái:** Hoàn thành (Đã kiểm chứng `typecheck`, `lint`, `build`, `test:session`, `gitnexus detect-changes`)

- ⏱️ **Thời gian lập:** Chủ Nhật, 29/11/2026, 19:10 (UTC+7)
- ⏱️ **Thời gian cập nhật:** Chủ Nhật, 29/11/2026, 19:18 (UTC+7)

---

## 1. Mục tiêu (Objective)
1. **Gom nhóm thanh điều hướng Buyer (`buyerNavigationSections`)**: Rút gọn từ 10 mục phẳng lộn xộn xuống còn 4–5 mục chính rõ ràng, phân nhóm theo nghiệp vụ:
   - `Trang chủ` (`/`)
   - `Sản phẩm` (`/catalog`, kèm mega-menu danh mục sản phẩm)
   - `Đấu giá` (`/auctions`, kèm dropdown: `Đấu giá trực tiếp`, `Đấu giá của tôi`, `Theo dõi phiên`, `Đơn đấu giá`)
   - `Giao dịch & Uy tín` (kèm dropdown: `Cọc của tôi`, `Hoàn tiền` [flag `refunds`], `Uy tín của tôi`, `Báo cáo`)
   - `Đăng ký bán hàng` (`/buyer/become-seller`, ẩn khi người dùng đã là Seller)
2. **Sửa triệt để lỗi hover dropdown bị mất khi di chuột từ trigger xuống menu**:
   - Thêm hover-bridge vô hình nối liền trigger và dropdown panel (xóa khe hở `padding-bottom` của `.buyer-nav-wrap`).
   - Thêm close-delay (~160ms) khi `onMouseLeave` và hủy timer khi `onMouseEnter` để di chuột chéo góc không bị đóng đột ngột.
   - Đảm bảo các thẻ/link trong dropdown bấm được bình thường, hỗ trợ click toggle, bàn phím (`Escape`, focus/blur), và click ngoài để đóng.
   - Đảm bảo `fluid-nav-indicator` highlight đúng nhóm cha khi người dùng đang ở một route con trong dropdown.

---

## 2. Context & Files cần đọc
- `src/constants/navigation.ts`
- `src/components/layout/Shells.tsx`
- `src/components/layout/NavLinks.tsx`
- `src/styles/home-glass.css`
- `src/styles/globals.css`
- `src/lib/features/feature-flags.ts`
- `src/lib/features/use-enabled-navigation.ts`

---

## 3. Phân tích rủi ro & Phạm vi ảnh hưởng (Impact Analysis)
- Kết quả GitNexus `impact` cho `NavLinks`: `risk: HIGH` (10 callers qua `BuyerHeaderNav`, `PortalShell`, `AdminShellClient`, `SellerShellClient`, `StaffShellClient`).
- Giữ nguyên toàn bộ hành vi `variant="side"` cho Admin/Staff/Seller sidebar để không gây regression.
- Giữ nguyên export `buyerNavigation: NavigationItem[]` (derive từ `buyerNavigationSections`) để đảm bảo tương thích ngược.

---

## 4. Checklist các bước thực hiện (Step-by-Step Implementation)
- [x] **Bước 1:** Cập nhật `src/constants/navigation.ts`: thêm `buyerNavigationSections: NavigationSection[]` (nhóm `Đấu giá` và `Giao dịch & Uy tín`), giữ `buyerNavigation` tương thích ngược.
- [x] **Bước 2:** Cập nhật `src/components/layout/Shells.tsx`: `BuyerHeaderNav` dùng `useEnabledNavigationSections(buyerNavigationSections)` và truyền `sections` vào `NavLinks` (`variant="top"`).
- [x] **Bước 3:** Cập nhật `src/components/layout/NavLinks.tsx`:
  - Hỗ trợ `sections` cho `variant="top"` (render mục đơn và mục nhóm có dropdown).
  - Thêm cơ chế hover + close-delay (160ms) + click outside + `Escape` + `activeGroupId` để highlight đúng pill cha và giữ dropdown ổn định khi di chuột vào các thẻ con.
- [x] **Bước 4:** Cập nhật `src/styles/home-glass.css`:
  - Thêm style cho `.buyer-nav-group`, `.buyer-nav-dropdown`, hover-bridge `::before`, thẻ link dạng card/pill gọn đẹp, dễ bấm trong dropdown.
  - Đảm bảo `z-index` của `.buyer-header` và dropdown nổi trên nội dung trang.
- [x] **Bước 5:** Kiểm chứng bằng `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:session` và `gitnexus detect-changes`.

---

## 5. Lệnh kiểm chứng (Verification)
```bash
npm --prefix /home/yuikiri/Documents/Code/Yuikiri/Github/Nexus-Fe run typecheck
npm --prefix /home/yuikiri/Documents/Code/Yuikiri/Github/Nexus-Fe run lint
npm --prefix /home/yuikiri/Documents/Code/Yuikiri/Github/Nexus-Fe run build
npm --prefix /home/yuikiri/Documents/Code/Yuikiri/Github/Nexus-Fe run test:session
```

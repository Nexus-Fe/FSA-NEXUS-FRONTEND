# Kế hoạch: Thêm bộ lọc theo User ID trên trang /admin/users

- ⏱️ **Thời gian lập kế hoạch:** Thứ Ba, 01/12/2026, 02:00 (UTC+7)
- ⏱️ **Thời gian cập nhật gần nhất:** Thứ Ba, 01/12/2026, 02:08 (UTC+7)

---

## 1. Tóm Tắt Mục Tiêu
- Bổ sung ô lọc theo User ID (UUID) trên trang quản trị `/admin/users` (`AdminUsersScreen.tsx`) và truyền tham số `userId` qua `adminUsersService.list` tới API `GET /api/v1/admin/users`.

## 2. Danh Sách Tệp Đã Chỉnh Sửa
- `src/features/admin/services/admin-users.service.ts` — Thêm tham số tùy chọn `userId?: string` trong `adminUsersService.list`.
- `src/features/admin/AdminUsersScreen.tsx` — Thêm ô input `Lọc theo User ID`, validate định dạng UUID trước khi gọi API, cập nhật nút `Đặt lại` để reset đầy đủ trạng thái lọc, cập nhật placeholder tìm kiếm chung.
- `src/features/admin/AdminRolesScreen.tsx` — Cập nhật placeholder ô tìm kiếm hỗ trợ tìm theo `User ID` qua `keyword`.

## 3. Lộ Trình Triển Khai

### GIAI ĐOẠN 1: Service & UI Filter
- [x] **Task 1.1:** Cập nhật `admin-users.service.ts` hỗ trợ query param `userId`.
- [x] **Task 1.2:** Cập nhật `AdminUsersScreen.tsx` thêm trường nhập `Lọc theo User ID` với validation UUID và đồng bộ `useApiResource`.
- [x] **Task 1.3:** Cập nhật placeholder tìm kiếm trong `AdminRolesScreen.tsx`.

### GIAI ĐOẠN 2: Verification
- 🔄 **Phase Check Gate:**
  - [x] `npm run typecheck` passed.
  - [x] `npx eslint src/features/admin/AdminUsersScreen.tsx src/features/admin/AdminRolesScreen.tsx src/features/admin/services/admin-users.service.ts` passed.
  - [x] `npm run build` passed.

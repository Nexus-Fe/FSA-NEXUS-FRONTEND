# BÁO CÁO KẾ HOẠCH TRIỂN KHAI (ĐÃ CHỐT PHƯƠNG ÁN): CHỌN ĐƠN VỊ VẬN CHUYỂN + IN VẬN ĐƠN + CHẶN NHẬP KHO SP CHƯA DUYỆT

> **Dự án:** Sàn Thương mại Điện tử Đấu giá FSA Nexus (`FSA-NEXUS-FRONTEND`)  
> **Branch thực hiện:** `feat/checkout-carrier-selection` (đã tạo mới từ `dev`)  
> **Ngày chốt phương án:** 29/11/2026  
> **Trạng thái:** **ĐÃ CHỐT ĐẦY ĐỦ OPTION — CHỜ BẠN DUYỆT ĐỂ TRIỂN KHAI**

---

## I. TÓM TẮT CÁC QUYẾT ĐỊNH ĐÃ CHỐT

| Hạng mục | Phương án đã chốt |
| --- | --- |
| **1. Đơn vị vận chuyển tại `/buyer/checkout`** | 2 nút radio: **Giao Hàng Nhanh (GHN)** *(mặc định)* và **Vận chuyển Mô phỏng (Simulator)** *(cước cố định `25.000đ`, bỏ qua chặn `ghnWriteBlock` khi GHN lag/lỗi)*. |
| **2. Tự động gọi lại API tính cước** | Khi đã xác nhận địa chỉ (`shippingConfirmed && !editingShipping`), đổi radio giữa `GHN` ↔ `SIMULATOR` sẽ **tự động gọi lại `POST /api/v1/checkouts/quote`** kèm `carrierCode` mới (đồng nhất với cơ chế đổi Phương thức thanh toán / Voucher hiện tại). |
| **3. Hiển thị đơn vị vận chuyển** | Có hiển thị dòng **"Đơn vị vận chuyển"** (*Giao Hàng Nhanh (GHN)* hoặc *Vận chuyển Mô phỏng (Simulator)*) ở **cột Tóm tắt đơn hàng** và **màn Thanh toán thành công**. |
| **4. Phạm vi gộp thêm từ 2 patch** | Gộp cả sửa đường dẫn in phiếu giao hàng (`/api/gateway/api/v1/...`) từ patch `0001` và chặn nhập kho sản phẩm chưa duyệt từ patch `0002` (**bỏ `src/types/firebase.d.ts`** để không ghi đè type thật của `firebase`). |

---

## II. BẢN ĐỒ VỊ TRÍ THEO ROLES & CHI TIẾT TỪNG FILE SẼ CHỈNH SỬA

### 1. Role Buyer / Customer / Seller — Trang Thanh toán (`/buyer/checkout`)
- **File:** `src/features/commerce/BuyerCommerceScreens.tsx` (`CheckoutScreen`)
- **Chi tiết thay đổi:**
  - Thêm state `carrierCode: "GHN" | "SIMULATOR"` (mặc định `"GHN"`), đưa vào `baseKey`, `quoteKey` và payload `POST /api/v1/checkouts/quote`.
  - Khi `carrierCode === "SIMULATOR"`, bỏ qua chặn `ghnWriteBlock(ghnCheck)` ở cả `useEffect` auto-quote và `handleCheckoutSubmit`.
  - Thêm `<fieldset className="checkout-payment-methods">` chọn **Giao Hàng Nhanh (GHN)** / **Vận chuyển Mô phỏng (Simulator)** phía trên khối *"Phương thức thanh toán"*.
  - Hiển thị dòng **"Đơn vị vận chuyển"** tại cột **Tóm tắt đơn hàng** (bên phải) và trên **màn Thanh toán thành công** (`completedOrder`).

### 2. Role Admin & Seller — In phiếu giao hàng (Vận đơn GHN / Simulator)
- **Files:**
  - `src/features/admin/AdminShipmentsScreen.tsx` (`/admin/shipments` — Role `Admin`)
  - `src/features/fulfillment/components/TrackingCodeBar.tsx` (dùng chung ở chi tiết đơn/vận đơn Seller & Buyer)
- **Chi tiết thay đổi:**
  - Nếu `printUrl` / `labelPrintUrl` bắt đầu bằng `/api/v1/`, tự động ghép tiền tố `/api/gateway` (`/api/gateway/api/v1/...`) trước khi gọi `window.open(..., "_blank", "noopener,noreferrer")` để đi qua Next.js BFF proxy.

### 3. Role Seller — Chặn nhập kho sản phẩm chưa được Staff duyệt (`/seller/inventory`)
- **File:** `src/features/seller/SellerScreens.tsx` (`SellerInventoryScreen`)
- **Chi tiết thay đổi:**
  - Trong `submitIntake()`: Chặn sớm khi `activeRow?.product.status.toUpperCase() !== "ACTIVE"` và hiện thông báo `"Sản phẩm chưa được Staff phê duyệt. Không thể nhập hàng vào kho."`.
  - Trên bảng kho: Gắn thêm `<span className="badge badge-amber">Chưa thể nhập hàng (Chờ duyệt)</span>` cho sản phẩm chưa `ACTIVE`.
  - Vô hiệu hóa (`disabled`) nút **"+ Nhập hàng"** trên từng dòng và nút **"+ Xác nhận nhập kho"** trong modal kèm `title` tooltip giải thích rõ lý do.

---

## III. KẾ HOẠCH KIỂM THỬ SAU KHI TRIỂN KHAI

1. `npx eslint` trên toàn bộ 4 file chỉnh sửa (`BuyerCommerceScreens.tsx`, `AdminShipmentsScreen.tsx`, `TrackingCodeBar.tsx`, `SellerScreens.tsx`) → `0` errors, `0` warnings mới.
2. `npm run typecheck` → Pass (`0` lỗi).
3. `npm run build` → Compiled successfully.
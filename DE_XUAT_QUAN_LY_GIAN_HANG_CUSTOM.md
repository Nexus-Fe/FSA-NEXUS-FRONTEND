# BÁO CÁO KẾ HOẠCH TRIỂN KHAI (ĐÃ CHỐT PHƯƠNG ÁN): MỤC "QUẢN LÝ GIAN HÀNG" (CUSTOM ĐẦU TRANG SHOP)

> **Dự án:** Sàn Thương mại Điện tử Đấu giá FSA Nexus (`FSA-NEXUS-FRONTEND` + `UserService`)  
> **Branch triển khai:** Tạo mới `feat/seller-shop-management` ở cả **FE** và **BE (`UserService`)**  
> **Ngày chốt phương án:** 29/11/2026  
> **Trạng thái:** **ĐÃ CHỐT ĐẦY ĐỦ OPTION — SẴN SÀNG TRIỂN KHAI KHI BẠN DUYỆT**  
> **Ràng buộc bắt buộc:**
> 1. **Không phát sinh / lặp lại component UI thừa** — tái sử dụng 100% primitives và sub-components hiện có.
> 2. **Dùng kiến trúc Colocated + Scoped Context State (State Cha – State Con)** tách riêng `StateContext` (đọc) và `DispatchContext` (ghi) + `useReducer` thuần TypeScript.

---

## I. TÓM TẮT CÁC QUYẾT ĐỊNH ĐÃ CHỐT

| Hạng mục | Phương án đã chốt |
| --- | --- |
| **1. Vị trí & Route (Role Seller)** | Route riêng **`/seller/shop-management`**, nằm trong nhóm menu **"Gian hàng & Sản phẩm"** ngay cạnh **"Hồ sơ gian hàng"** (`/seller/shop`). |
| **2. Lưu trữ dữ liệu (BE + DB thật)** | Triển khai đồng bộ **Backend thật tại `UserService`** (thêm cột `ShowcaseConfigJson` kiểu `jsonb` trên `SellerProfile` qua EF Core Migration) + 3 endpoint `/api/v1/sellers/...` (tự động đi qua Gateway `sellers-route`: `/api/v1/sellers/{**catch-all}`, không cần sửa Gateway). |
| **3. Ô lớn Voucher của Shop** | Hiển thị ở **đầu tab "Dạo shop"**: gồm **Tiêu đề + nội dung khuyến mãi Seller tự nhập** **KÈM** các thẻ **Voucher thật của shop** (lấy từ `discountService`, có mã code, mức giảm, điều kiện đơn tối thiểu, nhãn *Mới/Hot*, nút **Sao chép mã**). |
| **4. Khu vực Sản phẩm nổi bật bên dưới** | **1 khu vực chung (tối đa 6 sản phẩm)** ngay dưới ô Voucher; mỗi sản phẩm Seller tự chọn nhãn (**Sale** / **Khuyến mãi** / **Bán chạy** / **Mới**) + nút **Lên / Xuống** để sắp thứ tự ưu tiên. |
| **5. Voucher gắn theo từng mặt hàng** | Có gắn **badge mã giảm giá** (VD: `Mã SALE20K`) trực tiếp lên thẻ sản phẩm nổi bật nếu sản phẩm đó có voucher `scopeType: "Product"` hoặc được Seller ghép voucher. |
| **6. Live Preview & Vị trí hiển thị** | Hiển thị trên **đầu tab "Dạo shop"** tại `/shops/[id]` **+** có khung **Xem trước trực tiếp (Live Preview)** ngay trong trang `/seller/shop-management` của Seller. |
| **7. Branch & Kiểm thử** | Tạo branch mới `feat/seller-shop-management` ở cả FE và BE (`UserService`), có **unit test cả BE (`dotnet test`) lẫn FE (`node --test`, `typecheck`, `lint`, `build`)**. |

---

## II. THIẾT KẾ BACKEND (`UserService` — .NET 8 Clean Architecture)

### 1. Database & Entity (`SellerProfile`)
- **Entity:** `User.Domain/Entities/SellerProfile.cs`
  - Thêm thuộc tính nullable: `public string? ShowcaseConfigJson { get; set; }`
- **EF Core Configuration:** `User.Infrastructure/Persistence/Configurations/SellerProfileConfiguration.cs`
  - Map cột `showcase_config_json` với `HasColumnType("jsonb")` (nullable, an toàn 100% với dữ liệu hiện hữu).
- **EF Core Migration:** Tạo migration mới trong `User.Infrastructure/Persistence/Migrations/` (ví dụ `AddSellerShowcaseConfig`).

### 2. Hợp đồng API REST (`SellerController.cs` — `[Route("api/v1/sellers")]`)
*(Gateway đã có route `"sellers-route": "/api/v1/sellers/{**catch-all}" -> user-cluster`, nên tự động thông qua Gateway.)*

| Method & Endpoint | Quyền | Mục đích |
| --- | --- | --- |
| `GET /api/v1/sellers/showcase` | `[RequireRole("Seller")]` | Seller đọc cấu hình tùy biến gian hàng của chính mình (trả cấu hình mặc định rỗng nếu chưa từng lưu). |
| `PUT /api/v1/sellers/showcase` | `[RequireRole("Seller")]` | Seller lưu cấu hình mới (validate tối đa 6 sản phẩm ghim, tối đa 6 voucher ghim, độ dài tiêu đề/mô tả, nhãn hợp lệ `SALE \| PROMO \| BESTSELLER \| NEW`). |
| `GET /api/v1/sellers/{id:guid}/showcase` | Public (AllowAnonymous) | Buyer / Guest đọc cấu hình đầu gian hàng của shop `{id}` khi mở `/shops/[id]`. |

### 3. Cấu trúc JSON Payload chuẩn (`SellerShowcaseDto`)
```json
{
  "enabled": true,
  "voucherSection": {
    "title": "Ưu đãi đặc biệt từ gian hàng",
    "description": "Lưu mã giảm giá ngay để áp dụng cho đơn hàng hôm nay.",
    "pinnedVouchers": [
      {
        "voucherId": "uuid",
        "code": "SHOP20K",
        "name": "Giảm 20K đơn từ 200K",
        "scopeType": "Shop",
        "discountType": "FixedAmount",
        "discountValue": 20000,
        "minOrderAmount": 200000,
        "maxDiscountAmount": null,
        "endsAt": "2026-12-31T23:59:59Z",
        "badge": "NEW"
      }
    ]
  },
  "featuredSection": {
    "title": "Sản phẩm Sale & Bán chạy nhất",
    "pinnedProducts": [
      {
        "productId": "uuid",
        "badge": "SALE",
        "voucherCode": "SALE20K"
      }
    ]
  },
  "updatedAt": "2026-11-29T01:30:00Z"
}
```
> **Lưu ý an toàn dữ liệu:**
> - Với `pinnedProducts`, BE chỉ lưu định danh & metadata hiển thị (`productId`, `badge`, `voucherCode?`); khi render ở `/shops/[id]`, FE luôn đối chiếu giá, ảnh và trạng thái `ACTIVE` thực tế từ CatalogService để không bao giờ hiển thị giá giả hoặc sản phẩm đã ẩn/hết hạn.
> - Unit tests BE sẽ được bổ sung trong `User.Tests/SellerControllerRestTests.cs` (test 200 GET mặc định, PUT hợp lệ + đọc lại từ public endpoint, 400 vượt quá 6 sản phẩm / nhãn sai, 401/403 sai quyền).

---

## III. THIẾT KẾ FRONTEND (`FSA-NEXUS-FRONTEND`)

### 1. Bản đồ vị trí theo Roles

| Role | Route & Vị trí Menu | Trải nghiệm |
| --- | --- | --- |
| **Seller** (`RoleGate allowedRoles={["Seller"]}`) | Menu **"Gian hàng & Sản phẩm"** → **"Quản lý gian hàng"** (`/seller/shop-management`) | Tùy biến ô Voucher lớn, chọn tối đa 6 sản phẩm Sale/Khuyến mãi/Bán chạy, gắn nhãn & mã voucher theo mặt hàng, sắp thứ tự Lên/Xuống, xem Live Preview bên cạnh và bấm Lưu vào DB thật. |
| **Public / Buyer** (`(marketplace)`) | `/shops/[id]` → **đầu tab "Dạo shop"** | Hiển thị ngay ô lớn Voucher của shop (có nút Sao chép mã) và ngay bên dưới là lưới tối đa 6 sản phẩm Sale/Khuyến mãi/Bán chạy (kèm nhãn + badge `Mã ...` nếu có voucher theo mặt hàng). |

### 2. Kiến trúc State Cha – State Con (`Colocated + Scoped Context State`)

```mermaid
flowchart TD
  P["Parent: SellerShopManagementScreen\n(useReducer(shopShowcaseReducer) + tải showcase, sellerProducts, sellerVouchers)"] --> D["ShopShowcaseDispatchContext.Provider\n(chỉ truyền dispatch ổn định)"]
  P --> S["ShopShowcaseStateContext.Provider\n({ config, dirty, saving, saved, error, products, vouchers })"]
  S --> C1["Nhánh Con 1: Cấu hình Ô lớn Voucher\n(Colocated state: ô tìm voucher, lọc Shop/Product)"]
  S --> C2["Nhánh Con 2: Chọn & sắp thứ tự 6 Sản phẩm nổi bật\n(Colocated state: ô tìm sản phẩm, chọn nhãn & voucher SP)"]
  S --> C3["Nhánh Con 3: Khung Live Preview đầu tab Dạo shop\n(Đọc trực tiếp từ ShopShowcaseStateContext, cập nhật tức thì)"]
  C1 -- "dispatch(SET_VOUCHER_COPY / TOGGLE_VOUCHER / MOVE_VOUCHER)" --> D
  C2 -- "dispatch(TOGGLE_PRODUCT / MOVE_PRODUCT / SET_PRODUCT_BADGE / SET_PRODUCT_VOUCHER)" --> D
  C3 -- "dispatch(RESET_CHANGES / SAVE)" --> D
```

- **Module thuần TypeScript:** `src/features/seller/shop-showcase-state.ts` (không import React — test trực tiếp bằng `node --test`).
- **Không phát sinh component UI lặp lại:** Tái sử dụng 100% primitives sẵn có (`PageHeading`, `SectionHeading`, `Card`, `Badge`, `ButtonLink`, `TruncatedText`, `FluidChoiceBar`, `BackendImage`, `ThumbnailBox`, `EmptyState`, `ErrorState`, `CardGridSkeleton`, `ConfirmDialog`, `Icon`).

### 3. Danh sách file sẽ tạo / sửa
- **Backend (`UserService` — branch `feat/seller-shop-management`):**
  1. `User.Domain/Entities/SellerProfile.cs`
  2. `User.Infrastructure/Persistence/Configurations/SellerProfileConfiguration.cs`
  3. `User.Infrastructure/Persistence/Migrations/<Timestamp>_AddSellerShowcaseConfig.cs`
  4. `User.Application/Services/Seller/SellerDtos.cs`, `ISellerService.cs`, `SellerService.cs`
  5. `User.Api/Controllers/Public/SellerController.cs`
  6. `User.Tests/SellerControllerRestTests.cs`
- **Frontend (`FSA-NEXUS-FRONTEND` — branch `feat/seller-shop-management`):**
  1. `src/constants/routes.ts` & `src/constants/navigation.ts`
  2. `src/app/(dashboard)/seller/shop-management/page.tsx` & `src/components/client/ClientScreens.tsx`
  3. `src/features/seller/services/seller.service.ts` (thêm `getMyShowcase`, `updateMyShowcase`, `getPublicShowcase`)
  4. `src/features/seller/shop-showcase-state.ts` (pure reducer + types + validation)
  5. `src/features/seller/SellerScreens.tsx` (`SellerShopManagementScreen`)
  6. `src/features/catalog/ShopScreen.tsx` (hiển thị Ô lớn Voucher + 6 Sản phẩm Sale/Khuyến mãi/Bán chạy ngay đầu tab *Dạo shop*)
  7. `src/styles/globals.css` (class layout tối thiểu dùng biến CSS sẵn có)
  8. `tests/wp2-seller-rules.test.mjs` (bổ sung unit test cho `shopShowcaseReducer`)

---

## IV. KẾ HOẠCH KIỂM THỬ & NGHIỆM THU

1. **Backend:** `dotnet test User.sln` pass 100% (bao gồm test mới cho `GET/PUT /api/v1/sellers/showcase` và `GET /api/v1/sellers/{id}/showcase`).
2. **Frontend:**
   - `node --experimental-transform-types --loader ./tests/alias-loader.mjs --test tests/wp2-seller-rules.test.mjs` (test reducer thuần: giới hạn 6 sản phẩm, đổi thứ tự Lên/Xuống, gắn nhãn & mã voucher, reset form).
   - `npm run typecheck`, `npm run lint` (`0` errors, `0` warnings mới), `npm run build`.
3. **Báo cáo bàn giao sau triển khai:** Cập nhật chi tiết toàn bộ thay đổi BE + FE, vị trí trong từng role và kết quả kiểm thử vào file báo cáo `.md`.

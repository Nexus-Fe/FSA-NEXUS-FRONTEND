# BÁO CÁO TRIỂN KHAI VÀ TỐI ƯU TRANG GIAN HÀNG (SHOP PAGES)

> **Dự án:** Sàn Thương mại Điện tử Đấu giá FSA Nexus (`FSA-NEXUS-FRONTEND`)  
> **Branch thực hiện:** `feat/shop-page-colorex-state` (tạo từ `feat/seller-inventory-alerts` @ commit `f946f4d`)  
> **Ngày báo cáo:** 28/11/2026  
> **Tài liệu tham chiếu:** `design-plans/nexus-role-ui-gap-and-implementation-plan-2026-10-28.md`, `design-plans/csr-22-screen-plan.md`, `design-plans/phase2-selected-fe-roadmap-2026-11-15.md`  
> **Nguyên tắc thực hiện:** Tái sử dụng 100% primitives & sub-components sẵn có (**không phát sinh thêm component file mới**), áp dụng cấu trúc **Colocated + Scoped Context State** cho quan hệ **State Cha – State Con**.

---

## I. TỔNG QUAN MỤC TIÊU VÀ PHẠM VI

Đợt triển khai này hoàn thiện hệ thống **Trang Gian Hàng** theo các bản kế hoạch trong `design-plans/` và kiến trúc thực tế của codebase hiện hữu, tập trung vào 3 mục tiêu cốt lõi:

1. **Không phát sinh thêm component thừa:** Tái sử dụng toàn bộ UI primitives (`Card`, `Badge`, `ButtonLink`, `PageHeading`, `TruncatedText`, `BackendImage`), màn hình (`CatalogScreen`), và sub-components sẵn có (`SellerShopAddressFields`, `SavedShopArea`, `SellerAuctionStats`).
2. **Tổ chức State Cha – State Con theo mô hình Colocated + Scoped Context (`useReducer` + Split Read/Dispatch Context):**
   - Tách riêng **Read Context** (`*StateContext`) và **Dispatch Context** (`*DispatchContext`) để các nhánh con chỉ gửi action không bị re-render thừa khi state cha thay đổi.
   - Đẩy state tương tác chi tiết (dropdown địa chỉ GHN 3 cấp, bộ lọc tìm kiếm/giá/danh mục) xuống **State Con (Colocated)**; **State Cha** chỉ quản lý vòng đời dữ liệu API, cờ đồng bộ (`dirty`, `busy`, `error`, `saved`, `formKey`, `resetVersion`) và điều phối reset qua `key`.
3. **Đồng bộ điều hướng và hoàn thiện trải nghiệm liên role:** Bổ sung lối vào **Gian hàng (`/shops`)** trên menu Buyer, chuẩn hóa breadcrumb `/shops/[id]`, bổ sung nút xem gian hàng công khai, lối tắt vận hành gian hàng và nút hủy thay đổi trên `/seller/shop`.

---

## II. BẢN ĐỒ VỊ TRÍ TRANG GIAN HÀNG TRONG CÁC ROLES

Bảng dưới đây ghi rõ toàn bộ các route, layout bảo vệ quyền (`RoleGate`), vị trí trên thanh điều hướng và màn hình liên quan đến **Gian hàng** trên toàn bộ các vai trò của hệ thống Nexus:

| Role / Phạm vi truy cập | URL Route | File Route (App Router) | Layout & Bảo vệ quyền (`RoleGate`) | Vị trí trên Menu Điều hướng (`src/constants/navigation.ts`) | Screen / Component đảm nhiệm |
| --- | --- | --- | --- | --- | --- |
| **Public / Guest** *(Khách chưa đăng nhập)* & **Buyer / Customer / Seller** | `/shops` | `src/app/(marketplace)/shops/page.tsx` | `src/app/(marketplace)/layout.tsx` (`BuyerShellClient`, công khai) | `buyerNavigation` → mục **"Gian hàng"** *(mới bổ sung)* | `ShopsDirectoryScreen` (`src/features/catalog/ShopsDirectoryScreen.tsx`) |
| **Public / Guest** & **Buyer / Customer / Seller** | `/shops/[id]` | `src/app/(marketplace)/shops/[id]/page.tsx` | `src/app/(marketplace)/layout.tsx` (`BuyerShellClient`, công khai) | Truy cập từ `/shops`, từ `MatchingShopCard` ở `/catalog`, từ trang chi tiết sản phẩm `/catalog/[id]`, hoặc nút **"Xem gian hàng công khai"** tại `/seller/shop` | `ShopScreen` (`src/features/catalog/ShopScreen.tsx`) + tái sử dụng `CatalogScreen` |
| **Public / Guest** & **Buyer** | `/`, `/catalog`, `/catalog/[id]` | `src/app/(marketplace)/page.tsx`, `catalog/page.tsx`, `catalog/[id]/page.tsx` | `src/app/(marketplace)/layout.tsx` (`BuyerShellClient`, công khai) | `buyerNavigation` → **"Trang chủ"**, **"Sản phẩm"** | `HomeScreen`, `CatalogScreen`, `ProductDetailScreen` |
| **Buyer / Customer / Seller** *(Đăng ký mở gian hàng)* | `/buyer/become-seller` | `src/app/(marketplace)/buyer/become-seller/page.tsx` | `src/app/(marketplace)/buyer/layout.tsx` (`RoleGate allowedRoles={["Buyer", "Customer", "Seller"]}`) | `buyerNavigation` → **"Đăng ký bán hàng"** (Stitch C1 `a35841fab3c94e49813a0e2bbc86dac8`) | `BecomeSellerScreen` (`src/features/seller/BecomeSellerScreen.tsx`) |
| **Seller** *(Quản lý hồ sơ gian hàng)* | `/seller/shop` | `src/app/(dashboard)/seller/shop/page.tsx` | `src/app/(dashboard)/seller/layout.tsx` (`RoleGate allowedRoles={["Seller"]}` + `SellerShellClient`) | `sellerNavigationSections` → nhóm **"Gian hàng & Sản phẩm"** → **"Hồ sơ gian hàng"** (Stitch `030d857b2b814fa2a6a204904dcaec04`) | `SellerShopScreen` (`src/features/seller/SellerScreens.tsx`) + `SellerShopAddressFields`, `SavedShopArea` |
| **Seller** *(Các màn vận hành liên kết từ `/seller/shop`)* | `/seller/products`, `/seller/inventory`, `/seller/orders`, `/seller/wallet` | `src/app/(dashboard)/seller/*/page.tsx` | `src/app/(dashboard)/seller/layout.tsx` (`RoleGate allowedRoles={["Seller"]}`) | `sellerNavigationSections` → **"Gian hàng & Sản phẩm"**, **"Đơn hàng & Vận chuyển"**, **"Tài chính & Khuyến mãi"** + **Lối tắt nhanh trong `/seller/shop`** | `SellerProductsScreen`, `SellerInventoryScreen`, `SellerOrdersScreen`, `SellerWalletScreen` |
| **Staff** *(Thẩm định mở gian hàng & duyệt sản phẩm)* | `/staff/sellers`, `/staff/sellers/[id]`, `/staff/product-moderation` | `src/app/(dashboard)/staff/sellers/**`, `product-moderation/page.tsx` | `src/app/(dashboard)/staff/layout.tsx` (`RoleGate allowedRoles={["Staff"]}`) | `staffNavigationSections` → nhóm **"Gian hàng & Sản phẩm"** → **"Duyệt người bán"**, **"Duyệt sản phẩm"** | `StaffSellersScreen`, `StaffSellerDetailScreen`, `StaffProductModerationScreen` |
| **Admin** *(Quản trị gian hàng, danh mục & kiểm duyệt)* | `/admin/sellers`, `/admin/sellers/[id]`, `/admin/categories`, `/admin/product-moderation` | `src/app/(dashboard)/admin/**` | `src/app/(dashboard)/admin/layout.tsx` (`RoleGate allowedRoles={["Admin"]}`) | `adminNavigationSections` → nhóm **"Người dùng & Gian hàng"** & **"Sản phẩm & Kiểm duyệt"** | `StaffSellersScreen`, `AdminCategoriesScreen`, `StaffProductModerationScreen` |

---

## III. KIẾN TRÚC STATE CHA – STATE CON (COLOCATED + SCOPED CONTEXT STATE)

### 1. Sơ đồ luồng dữ liệu Cha – Con tại `/seller/shop` (Role Seller)

```mermaid
flowchart TD
  A["Parent: SellerShopScreen\n(useApiResource + useReducer(sellerShopReducer))"] --> B["SellerShopDispatchContext.Provider\n(chỉ truyền dispatch ổn định)"]
  A --> C["SellerShopStateContext.Provider\n({ state, profile })"]
  C --> D["Card Tóm tắt: Thông tin đã lưu\n+ SavedShopArea (colocated GHN name lookup)"]
  C --> E["Card Chỉnh sửa: form key={formKey:resetVersion}"]
  E --> F["Child: SellerShopAddressFields\n(Colocated state: selection, chosenByUser, seenParentCodes)"]
  F -- "dispatch(SET_LOCATION_CHECK) & dispatch(MARK_DIRTY)" --> B
  F -- "hidden inputs: provinceId, districtId, wardCode" --> E
  E -- "onSubmit -> FormData -> sellerService.updateProfile()" --> A
```

- **State Cha (`SellerShopScreen` + `sellerShopReducer` trong `shop-form-key.ts`):**
  - Quản lý toàn bộ vòng đời form qua 8 action tường minh: `SYNC_SAVED_KEY`, `MARK_DIRTY`, `SET_LOCATION_CHECK`, `SUBMIT_START`, `SUBMIT_SUCCESS`, `SUBMIT_ERROR`, `CLEAR_SAVED`, `RESET_FORM`.
  - Chuẩn hóa dữ liệu từ `sellerService.getProfile(signal)` kết hợp `loadSafeRegistrationDraft(user?.id)` bằng hàm thuần `resolveSellerShopProfile(...)`.
  - Bảo vệ dữ liệu người dùng đang gõ: khi `dirty === true`, reload ngầm từ server sẽ **không** đổi `formKey` (nhờ `nextShopFormKey`). Khi bấm **"Hủy thay đổi"**, action `RESET_FORM` tăng `resetVersion`, buộc form và toàn bộ state con tự khôi phục về dữ liệu đã lưu mà không cần reload trang.
- **State Con (`SellerShopAddressFields` & `SavedShopArea`):**
  - Tự giữ state chọn Tỉnh → Quận → Phường (`selection`, `chosenByUser`) cục bộ trong subtree địa chỉ; mỗi thao tác chọn dropdown không kéo cả `SellerShopScreen` re-render thừa.
  - Tự đọc mã địa chỉ từ `useSellerShopState()` (vẫn giữ props optional tương thích ngược nếu gọi độc lập) và báo ngược trạng thái hợp lệ GHN + cờ `MARK_DIRTY` lên Cha qua `useSellerShopDispatch()`.

### 2. Sơ đồ luồng dữ liệu Cha – Con tại `/shops/[id]` (Role Public / Buyer)

```mermaid
flowchart TD
  P["Parent: ShopScreen\n(useApiResource GET /api/v1/sellers/{id} + useReducer(shopPageReducer))"] --> D["ShopPageDispatchContext.Provider"]
  P --> S["ShopPageStateContext.Provider\n({ state, profile, loading, error, reload })"]
  S --> H["Header Gian hàng (Card)\nLogo, Rating, Tổng SP, SellerAuctionStats, Copy Hotline"]
  H -- "dispatch(HOTLINE_COPIED)" --> D
  S --> C["Child: CatalogScreen (sellerId={sellerId}, showHeading=false)\nColocated state: CatalogFilters + URL searchParams + Pagination"]
```

- **State Cha (`ShopScreen`):** Sở hữu dữ liệu hồ sơ công khai của shop (`GET /api/v1/sellers/{id}`) và state tương tác cấp trang (`sellerId`, `copiedHotline`) qua `shopPageReducer` + cặp `ShopPageStateContext` / `ShopPageDispatchContext`.
- **State Con (`CatalogScreen`):** Tái sử dụng nguyên trạng với `sellerId={sellerId}` để tự giữ toàn bộ state bộ lọc (`keyword`, `categoryId`, `sortBy`, `minPrice`, `maxPrice`, `brand`, `minRating`, `mobileExpanded`) và đồng bộ URL — **không tạo thêm component lọc hay lưới sản phẩm riêng cho gian hàng**.

### 3. Bảng đối chiếu tái sử dụng (0 component file mới phát sinh)

| Thành phần UI / Logic | Nguồn sẵn có được tái sử dụng | Phát sinh file component mới? |
| --- | --- | --- |
| Khung thẻ, tiêu đề, nhãn trạng thái, nút điều hướng | `Card`, `Badge`, `ButtonLink`, `PageHeading`, `TruncatedText` (`src/components/ui/Primitives.tsx`) | Không |
| Hiển thị ảnh gian hàng / sản phẩm | `BackendImage` (`src/components/ui/BackendImage.tsx`) | Không |
| Địa chỉ lấy hàng GHN 3 cấp & hiển thị tên khu vực | `SellerShopAddressFields`, `SavedShopArea` (`src/features/seller/components/SellerShopAddressFields.tsx`) | Không |
| Thống kê đấu giá của gian hàng | `SellerAuctionStats` (`src/features/auction/SellerAuctionStats.tsx`) | Không |
| Bộ lọc, lưới sản phẩm & phân trang trong gian hàng | `CatalogScreen` (`src/features/catalog/CatalogScreens.tsx`) | Không |
| API domain gian hàng Seller | `sellerService.getProfile`, `sellerService.updateProfile` (`src/features/seller/services/seller.service.ts`) | Không |

---

## IV. CHI TIẾT TỪNG FILE ĐÃ CHỈNH SỬA

Tổng cộng **6 file hiện hữu** được chỉnh sửa (**0 file component mới được tạo**):

### 1. `src/features/seller/shop-form-key.ts`
- **Thay đổi:**
  - Giữ nguyên tuyệt đối 2 hàm thuần `nextShopFormKey` và `shopFormSavedKey` (tương thích 100% với bộ unit test `tests/wp2-seller-rules.test.mjs`).
  - Bổ sung kiểu dữ liệu và hàm thuần (không phụ thuộc React) cho state cha của trang gian hàng Seller:
    - `ResolvedSellerShopProfile` & `resolveSellerShopProfile(data, draft, fallbackSellerId)`
    - `SellerShopState`, `SellerShopAction`, `createInitialSellerShopState(savedKey)`, `sellerShopReducer(state, action)`
- **Lý do:** Đưa toàn bộ logic chuyển trạng thái và chuẩn hóa dữ liệu hồ sơ gian hàng ra module thuần TypeScript, dễ bảo trì và có thể chạy trực tiếp dưới Node test runner.

### 2. `src/features/seller/components/SellerShopAddressFields.tsx`
- **Thay đổi:**
  - Định nghĩa và export cặp Scoped Context tách đọc/ghi: `SellerShopStateContext`, `SellerShopDispatchContext`, cùng 2 hook `useSellerShopState()` và `useSellerShopDispatch()`.
  - Cập nhật `SellerShopAddressFields` và `SavedShopArea`: các props `provinceId`, `districtId`, `wardCode`, `streetAddress`, `onCheck` trở thành optional — tự động lấy giá trị từ `SellerShopStateContext` khi nằm trong `SellerShopScreen` (vẫn tương thích nếu gọi độc lập kèm props).
  - Khi người dùng chọn địa chỉ GHN (`source === "user"`), component con giữ state `selection` & `chosenByUser` cục bộ và chủ động bắn `dispatch({ type: "MARK_DIRTY" })` + `dispatch({ type: "SET_LOCATION_CHECK", check })` lên state cha.
- **Lý do:** Triển khai trọn vẹn cấu trúc state cha – con mà không cần tạo thêm file component trung gian hay truyền props lặp đi lặp lại.

### 3. `src/features/seller/SellerScreens.tsx`
- **Thay đổi:**
  - Import `useReducer`, `SellerShopStateContext`, `SellerShopDispatchContext` và các hàm reducer/resolver từ `./shop-form-key`.
  - Xóa import thừa `api`, `ApiResponse` (chuyển sang dùng `sellerService.getProfile(signal)` và `sellerService.updateProfile(...)` theo đúng quy tắc phân tách API service trong `design-plans`).
  - Tái cấu trúc hoàn chỉnh `SellerShopScreen` (dòng 3267+):
    - Thay 6 `useState` rời rạc bằng `useReducer(sellerShopReducer, savedKey, createInitialSellerShopState)` và bọc cây giao diện bằng `SellerShopDispatchContext.Provider` + `SellerShopStateContext.Provider`.
    - Bổ sung thanh action trên `PageHeading`: nút **"Xem gian hàng công khai"** (`ROUTES.catalog.shop(profile.sellerId)`) và **"Ví doanh thu"** (`ROUTES.seller.wallet`).
    - Bổ sung hiển thị các trường dữ liệu thật từ BE nếu có (`ghnShopId`, `ratingAvg`, `totalProducts`) — không hiển thị số liệu giả khi BE không trả.
    - Bổ sung cụm lối tắt vận hành gian hàng trong thẻ tóm tắt: **Sản phẩm**, **Kho hàng**, **Đơn bán**, **Ví doanh thu** (dùng `ButtonLink` sẵn có).
    - Bổ sung nút **"Hủy thay đổi"** (chỉ hiện khi `state.dirty === true`) để gọi `dispatch({ type: "RESET_FORM", savedKey })`.
    - Bỏ truyền props lặp vào `<SavedShopArea />` và `<SellerShopAddressFields />` vì hai component con đã kết nối trực tiếp vào Context của Cha.
- **Lý do:** Bám sát Stitch frame *"Nexus Seller - Trang Cá Nhân & Ví Doanh Thu"* (`030d857b2b814fa2a6a204904dcaec04`), gom state về một nguồn chân lý duy nhất và nâng cao trải nghiệm chỉnh sửa hồ sơ.

### 4. `src/features/catalog/ShopScreen.tsx`
- **Thay đổi:**
  - Bổ sung `ShopPageStateContext`, `ShopPageDispatchContext`, `shopPageReducer`, `useShopPageState()`, `useShopPageDispatch()` làm tầng state cha cho trang gian hàng công khai `/shops/[id]`.
  - Sửa breadcrumb từ `Trang chủ / Sản phẩm / [Tên gian hàng]` sang đúng cấu trúc `Trang chủ / Gian hàng (/shops) / [Tên gian hàng]`.
  - Bổ sung lớp `buyer-glass-page` đồng bộ thị giác với `/shops`.
  - Bổ sung nút **"Sao chép" / "Đã sao chép"** ngay cạnh Hotline gian hàng (khi BE trả `hotline`), tự động reset sau 2,5 giây qua action `RESET_COPIED` của reducer.
  - Giữ nguyên `<CatalogScreen sellerId={sellerId} showHeading={false} />` làm tầng state con colocated cho bộ lọc và lưới sản phẩm.
- **Lý do:** Thống nhất kiến trúc state cha – con trên cả trang gian hàng Buyer/Public và Seller, sửa lỗi breadcrumb chưa trỏ về danh sách gian hàng `/shops`.

### 5. `src/constants/navigation.ts`
- **Thay đổi:**
  - Thêm mục `{ label: "Gian hàng", href: ROUTES.catalog.shops, icon: "store" }` vào `buyerNavigation` ngay sau mục `"Sản phẩm"`.
- **Lý do:** Giúp Buyer và khách truy cập có thể mở trực tiếp trang danh sách gian hàng `/shops` từ thanh điều hướng chính mà không cần gõ URL thủ công.

### 6. `src/styles/globals.css`
- **Thay đổi:**
  - Bổ sung 1 rule `.seller-shop-shortcuts` sử dụng biến `--line` hiện có để căn hàng nút lối tắt trong thẻ tóm tắt của `/seller/shop`.
- **Lý do:** Giữ nguyên hệ thống thiết kế Nexus (nền sáng, viền mảnh, không thêm palette hay thư viện UI mới).

---

## V. HỢP ĐỒNG API SỬ DỤNG TRÊN CÁC TRANG GIAN HÀNG

| Trang / Role | Method & Endpoint | Mục đích | Ghi chú dữ liệu |
| --- | --- | --- | --- |
| `/shops` (Public/Buyer) | `GET /api/v1/sellers?search=&page=&pageSize=12` | Tìm kiếm & phân trang danh sách gian hàng | Qua `catalogService.searchShops` |
| `/shops/[id]` (Public/Buyer) | `GET /api/v1/sellers/{sellerId}` | Đọc hồ sơ công khai gian hàng (tên, logo, hotline, rating, tổng SP) | Hiển thị trạng thái lỗi/tải lại độc lập nếu API lỗi |
| `/shops/[id]` (Public/Buyer) | `GET /api/v1/sellers/{sellerId}/auction-statistics` | Đọc thống kê đấu giá công khai của gian hàng | Ẩn êm nếu chưa có dữ liệu (`SellerAuctionStats`) |
| `/shops/[id]` (Public/Buyer) | `GET /api/v1/products/search?sellerId=...&saleType=REGULAR&status=ACTIVE` | Lọc & phân trang sản phẩm của riêng gian hàng | Tái sử dụng `CatalogScreen` |
| `/seller/shop` (Seller) | `GET /api/v1/sellers/profile` | Đọc hồ sơ gian hàng nội bộ của Seller đang đăng nhập | Qua `sellerService.getProfile` |
| `/seller/shop` (Seller) | `PATCH /api/v1/sellers/profile` | Cập nhật `shopName`, `hotline`, `pickupAddress`, `provinceId`, `districtId`, `wardCode` | Qua `sellerService.updateProfile`, có chặn `ghnWriteBlock` |
| `/seller/shop` (Seller) | `GET` danh mục Tỉnh/Quận/Phường GHN (`locationService`) | Đổ dropdown chọn địa chỉ lấy hàng và ánh xạ tên khu vực đã lưu | Colocated trong `SellerShopAddressFields` & `SavedShopArea` |

---

## VI. KẾT QUẢ KIỂM TRA VÀ XÁC MINH

Tất cả các kiểm tra tĩnh, unit test và biên dịch production đều đã được chạy trên branch `feat/shop-page-colorex-state`:

1. **Unit tests (`tests/wp2-seller-rules.test.mjs`):**
   - Kết quả: **16/16 pass, 0 fail** (bao gồm 3 test case kiểm tra `nextShopFormKey` và `shopFormSavedKey`).
2. **TypeScript Typecheck (`npm run typecheck` — `next typegen && tsc --noEmit`):**
   - Kết quả: **Pass (0 lỗi)**.
3. **ESLint (`npm run lint`):**
   - Kết quả: **0 errors** (đã dọn sạch 2 warning unused import mới phát sinh trong `SellerScreens.tsx`).
4. **Production Build (`npm run build`):**
   - Kết quả: **Compiled successfully**, sinh đủ **103 routes**, bao gồm đầy đủ:
     - `○ /shops`
     - `ƒ /shops/[id]`
     - `○ /seller/shop`
     - `○ /buyer/become-seller`
     - `○ /staff/sellers`, `ƒ /staff/sellers/[id]`
     - `○ /admin/sellers`, `ƒ /admin/sellers/[id]`

---

## VII. GHI CHÚ NGHIỆP VỤ & PHẠM VI TẠM HOÃN THEO `design-plans`

- **Voucher gian hàng (`P2-01` — `/seller/coupons`):** Đang tạm hoãn cả FE lẫn BE theo `phase2-selected-fe-roadmap-2026-11-15.md`, do đó không gắn khối nhập/áp mã giảm giá vào `/shops/[id]` hoặc lối tắt voucher vào `/seller/shop` khi feature flag chưa mở.
- **Đồng bộ kho Fulfillment:** Theo quy tắc chống suy diễn dữ liệu giả, `/seller/shop` giữ nguyên cảnh báo rằng trạng thái hồ sơ ở UserService không tự chứng minh kho đã được tạo ở Fulfillment; chỉ hiển thị `Mã kho GHN` khi backend trả về `ghnShopId` thật.
- **Kiểm thử E2E với Backend thật:** Cần smoke test trực tiếp trên môi trường có `Gateway + UserService + CatalogService + FulfillmentService` đang chạy để xác minh round-trip lưu `PATCH /api/v1/sellers/profile` và hiển thị cập nhật ngay tại `/shops/[id]`.

---

## VIII. CẬP NHẬT ĐỢT 2 — CHỌN THÊM SẢN PHẨM TỪ GIAN HÀNG & MINI-LAYOUT KIỂU SHOPEE TRONG SHOP

> **Commit đợt 1:** `4ee1571` (`feat(shop): ap dung cau truc parent-child colocated context state cho trang gian hang`)  
> **Nguyên tắc giữ vững:** **0 file component mới phát sinh** — tái sử dụng hoàn toàn `FluidChoiceBar`, `Card`, `Badge`, `ButtonLink`, `SectionHeading`, `BackendImage`, `EmptyState`, `ErrorState`, `CardGridSkeleton`, `SellerAuctionStats`, `CatalogScreen`.

### 1. Luồng "Chọn thêm sản phẩm từ gian hàng" khi đang mua sắm (Role Public / Buyer)

| Vị trí / Màn hình | File sửa đổi | Thay đổi chi tiết | Đích điều hướng |
| --- | --- | --- | --- |
| **Chi tiết sản phẩm (`/catalog/[id]`)** — Khối nút mua hàng | `src/features/catalog/ProductDetailScreen.tsx` | Thêm nút **"Chọn thêm từ gian hàng"** ngay cạnh nút `Thêm vào giỏ` & `Xem giỏ hàng` | `/shops/[sellerId]?tab=products` |
| **Chi tiết sản phẩm (`/catalog/[id]`)** — Toast sau khi thêm giỏ | `src/features/catalog/ProductDetailScreen.tsx` | Bổ sung link **"Mua thêm từ gian hàng"** cạnh `Xem giỏ hàng` để người mua gộp đơn ngay sau khi thêm 1 sản phẩm | `/shops/[sellerId]?tab=products` |
| **Chi tiết sản phẩm (`/catalog/[id]`)** — Thẻ gian hàng bên phải & Khu vực gợi ý | `src/features/catalog/ProductDetailScreen.tsx` | Cập nhật CTA thành **"Chọn thêm sản phẩm của gian hàng"** và bổ sung khối **"Sản phẩm khác của [Tên gian hàng]"** (tối đa 4 sản phẩm đang bán từ cùng `sellerId`, lọc bỏ sản phẩm hiện tại) kèm link **"Xem toàn bộ gian hàng →"** | `/shops/[sellerId]?tab=products` & `/catalog/[productId]` |
| **Giỏ hàng (`/buyer/cart`)** — Header mỗi nhóm gian hàng | `src/features/commerce/BuyerCommerceScreens.tsx` | Cập nhật link nhóm shop từ `Xem shop` thành **"Mua thêm từ shop"** mở thẳng tab danh sách sản phẩm của gian hàng đó | `/shops/[sellerId]?tab=products` |

### 2. Các trang Layout Mini kiểu Shopee trong `/shops/[id]` (`ShopScreen.tsx`)

Quản lý tập trung qua **State Cha (`shopPageReducer` + `ShopPageStateContext` / `ShopPageDispatchContext`)** với `activeTab` đồng bộ 2 chiều qua URL query `?tab=overview|products|auctions|info` và điều khiển bằng primitive `FluidChoiceBar` (`mode="tabs"`):

1. **Tab `Dạo shop` (`?tab=overview` — mặc định khi vào shop):**
   - Khối **Danh mục trong gian hàng**: Tự trích xuất các danh mục có mặt trong sản phẩm của shop; bấm vào danh mục nhảy thẳng sang `?tab=products&categoryId=...`.
   - Khối **Sản phẩm nổi bật của gian hàng**: Hiển thị tối đa 4 sản phẩm đang bán của shop cùng nút **"Xem tất cả sản phẩm →"** chuyển thẳng sang tab `products`.
2. **Tab `Tất cả sản phẩm` (`?tab=products` — tự động kích hoạt khi có query lọc hoặc khi đi từ nút "Mua thêm từ gian hàng"):**
   - Render trực tiếp **Child colocated state** `<CatalogScreen sellerId={sellerId} showHeading={false} />` gồm đầy đủ bộ lọc (từ khóa, danh mục, sắp xếp giá, khoảng giá, thương hiệu, đánh giá tối thiểu) và phân trang.
3. **Tab `Đấu giá & Uy tín` (`?tab=auctions`):**
   - Hiển thị điểm đánh giá trung bình thực tế từ BE, tái sử dụng `SellerAuctionStats` cho thống kê đấu giá công khai và nút dẫn sang sàn đấu giá `/auctions`.
4. **Tab `Thông tin gian hàng` (`?tab=info`):**
   - Layout 2 cột kiểu *Hồ sơ Shop*:
     - Cột trái: Tên gian hàng, mã người bán, đánh giá, tổng sản phẩm, ngày tham gia Nexus (`createdAt`), Hotline kèm nút **Sao chép** (quản lý bằng action `HOTLINE_COPIED` của reducer cha).
     - Cột phải: Cam kết giao dịch (Ví Nexus Escrow, vận chuyển GHN, hỗ trợ gộp đơn cùng shop) và lối tắt nhanh sang *Tất cả sản phẩm*, *Giỏ hàng*, *Khám phá gian hàng khác*.

### 3. Bổ sung CSS (`src/styles/globals.css`)
- Thêm 4 class layout gọn dùng token sẵn có: `.public-shop-tabs`, `.public-shop-mini-layout`, `.public-shop-cat-pills`, `.public-shop-info-grid`.


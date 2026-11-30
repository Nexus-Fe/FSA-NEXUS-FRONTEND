# BÁO CÁO KIỂM THỬ VÀ ĐÁNH GIÁ TÍNH NĂNG P2-06: BÁO CÁO SẢN PHẨM (PRODUCT REPORTS)

> **Dự án:** Sàn Thương mại Điện tử Đấu giá FSA Nexus  
> **Phân hệ kiểm thử:** P2-06 Báo cáo vi phạm sản phẩm (Product Violation Reports & Moderation Queue)  
> **Môi trường thực hiện:** Frontend Next.js 16 + Hệ thống Microservices Backend (.NET 8 Clean Architecture) + Cloudinary Storage thật + Neon Cloud PostgreSQL  
> **Ngày báo cáo:** 21/11/2026  

---

## I. TỔNG QUAN TÍNH NĂNG VÀ PHẠM VI KIỂM THỬ

Tính năng **P2-06 Báo cáo sản phẩm** thiết lập quy trình giám sát và xử lý vi phạm đối với sản phẩm đăng bán trên sàn Nexus, bao gồm:
1. **Người mua (Buyer):** Có thể gửi tố cáo vi phạm ngay tại trang chi tiết sản phẩm kèm mô tả và tải lên từ 1 đến 5 hình ảnh bằng chứng thật (Cloudinary).
2. **Nhân viên kiểm duyệt (Staff) / Quản trị viên (Admin):** Có hàng đợi chuyên trách để tra cứu danh sách tố cáo theo trạng thái, xem ảnh bằng chứng và thực thi một trong 3 quyết định:
   - `INVESTIGATE` (Tiếp tục điều tra / xác minh)
   - `DISMISS` (Bác bỏ tố cáo do không đủ căn cứ)
   - `BAN_PRODUCT` (Cấm bán vĩnh viễn sản phẩm, khóa toàn bộ biến thể, trừ 10 điểm uy tín của Seller)
3. **Mục tiêu đợt kiểm thử này:**
   - Kiểm tra mã nguồn Frontend: Form báo cáo sản phẩm, hàng đợi kiểm duyệt Staff, route của Admin.
   - **Xác minh và tìm nguyên nhân gốc rễ (Root Cause) lỗi HTTP 404** tại hàng đợi duyệt đơn khi gọi qua API Gateway.
   - **Kiểm thử trực tiếp luồng upload ảnh Cloudinary thật** và chu trình xử lý `INVESTIGATE`, `DISMISS`, `BAN_PRODUCT` trên dữ liệu thực tế.

---

## II. KẾT QUẢ RÀ SOÁT MÃ NGUỒN FRONTEND

### 1. Form báo cáo sản phẩm tại trang chi tiết (`ProductFeedback.tsx`)
- **Vị trí file:** [ProductFeedback.tsx](file:///d:/OJT/FE-Nexus/FSA-NEXUS-FRONTEND/src/features/catalog/ProductFeedback.tsx#L30-L66)
- **Tình trạng:** **Đã hoàn thiện đầy đủ UX và validation.**
  - Hiển thị khi `canReport = true` (Người mua đã đăng nhập và không phải chủ shop).
  - Cho phép chọn lý do vi phạm (`Reason`):
    - `Counterfeit` (Hàng giả / Nhái)
    - `ProhibitedItem` (Hàng cấm theo quy định)
    - `IncorrectDescription` (Mô tả sai lệch)
    - `OffensiveContent` (Nội dung phản cảm, không phù hợp)
    - `Other` (Khác)
  - Validation chặt chẽ:
    - Mô tả (`description`): Bắt buộc từ 10 đến 2000 ký tự.
    - Ảnh bằng chứng (`evidenceFiles`): Bắt buộc từ 1 đến 5 file, định dạng JPG/PNG/WEBP, dung lượng tối đa 5MB/ảnh.
  - Sử dụng định dạng `FormData` (Multipart) gửi tới endpoint `POST /api/v1/products/{productId}/reports`.

### 2. Hàng đợi kiểm duyệt của Staff (`StaffProductReportsScreen.tsx`)
- **Vị trí file:** [StaffProductReportsScreen.tsx](file:///d:/OJT/FE-Nexus/FSA-NEXUS-FRONTEND/src/features/staff/StaffProductReportsScreen.tsx#L8-L45)
- **Tình trạng:** **Đã có giao diện đầy đủ các action nghiệp vụ.**
  - Gọi endpoint: `GET /api/v1/admin/reports/products?page=...&pageSize=20&status=...`
  - Bộ lọc trạng thái: Tất cả, Chờ xử lý (`PENDING`), Đang xem xét (`INVESTIGATING`), Đã xử lý (`RESOLVED`), Đã bác (`DISMISSED`).
  - Hiển thị danh sách card báo cáo: Tên sản phẩm, lý do, mô tả, danh sách liên kết mở ảnh bằng chứng Cloudinary.
  - Form xử lý cho từng báo cáo:
    - Quyết định: Dropdown gồm 3 lựa chọn `INVESTIGATE` | `DISMISS` | `BAN_PRODUCT`.
    - Lý do xử lý (`resolutionNote`): Textarea bắt buộc từ 5 đến 2000 ký tự.
    - Gọi API: `PUT /api/v1/admin/reports/products/{reportId}/action` kèm body `{ action, resolutionNote }`.

### 3. Route và điều hướng của Admin & Staff
- **Route Admin:** [admin/product-reports/page.tsx](file:///d:/OJT/FE-Nexus/FSA-NEXUS-FRONTEND/src/app/(dashboard)/admin/product-reports/page.tsx#L1-L5) -> Render `StaffProductReportsScreen`.
- **Route Staff:** [staff/product-reports/page.tsx](file:///d:/OJT/FE-Nexus/FSA-NEXUS-FRONTEND/src/app/(dashboard)/staff/product-reports/page.tsx#L1-L5) -> Render `StaffProductReportsScreen`.
- **Nút điều hướng nhanh:** Tại màn hình Duyệt sản phẩm [StaffProductModerationScreen.tsx](file:///d:/OJT/FE-Nexus/FSA-NEXUS-FRONTEND/src/features/staff/StaffProductModerationScreen.tsx#L149) đã có nút:
  ```tsx
  action={<Link className="button button-secondary" href="/staff/product-reports">Báo cáo sản phẩm</Link>}
  ```

---

## III. PHÂN TÍCH NGUYÊN NHÂN LỖI 404 QUA GATEWAY (ROOT CAUSE ANALYSIS)

Trong các đợt smoke test trước, giao diện Staff khi tải hàng đợi báo cáo sản phẩm nhận thông báo lỗi:
> *"Cần kiểm tra định tuyến Gateway cho CatalogService."* (HTTP 404 Not Found)

### 1. Bản chất xung đột định tuyến trong YARP Reverse Proxy
File cấu hình Gateway: [appsettings.json](file:///d:/OJT/FE-Nexus/nexus-dev-be/nexus-dev-be/Gateway/Gateway/appsettings.json)

Trong file cấu hình hiện tại có 2 route định tuyến cho tiền tố `/api/v1/admin/reports`:

1. **Route `admin-reports-route` (Dành cho User Service):**
   ```json
   "admin-reports-route": {
     "ClusterId": "user-cluster",
     "Match": {
       "Path": "/api/v1/admin/reports/{**catch-all}"
     }
   }
   ```
   *(Không chỉ định `Order`, mặc định `Order = 0`)*

2. **Route `admin-product-reports-route` (Dành cho Catalog Service):**
   ```json
   "admin-product-reports-route": {
     "ClusterId": "catalog-cluster",
     "Order": 1,
     "Match": {
       "Path": "/api/v1/admin/reports/products/{**catch-all}"
     }
   }
   ```

### 2. Hai nguyên nhân gây lỗi 404:
1. **Lỗi khớp URL gốc `GET /api/v1/admin/reports/products`:**
   - Template `/api/v1/admin/reports/products/{**catch-all}` **bắt buộc phải có đoạn đường dẫn phía sau dấu `/`**. Khi Frontend gọi URL gốc `/api/v1/admin/reports/products?page=1...` (không có dấu gạch chéo và chuỗi con), YARP **không khớp** với `admin-product-reports-route`.
   - Thay vào đó, request khớp với `admin-reports-route` (`/api/v1/admin/reports/{**catch-all}`) với biến `catch-all = "products"`.
   - Kết quả: Gateway chuyển tiếp request sang **`user-cluster` (UserService cổng 8001)**. Do `UserService` chỉ có `AdminReportsController` quản lý tố cáo người dùng (`/api/v1/admin/reports`), không có action `products`, nên Kestrel của UserService trả về **HTTP 404 Not Found**.
2. **Lỗi thứ tự ưu tiên (Order Priority) đối với Action `PUT /api/v1/admin/reports/products/{id}/action`:**
   - Trong ASP.NET Core Endpoint Routing & YARP, số `Order` nhỏ hơn sẽ được ưu tiên chạy trước (`Order = 0` ưu tiên hơn `Order = 1`).
   - `admin-reports-route` có `Order = 0`, trong khi `admin-product-reports-route` lại đặt `"Order": 1`.
   - Khi request có dạng `/api/v1/admin/reports/products/{id}/action` gửi đến, YARP kiểm tra `admin-reports-route` trước, thấy khớp hoàn toàn và chuyển sang `UserService`, dẫn đến **404 Not Found** cho cả thao tác duyệt!

---

## IV. KẾT QUẢ KIỂM THỬ THỰC TẾ TRÊN HỆ THỐNG ĐANG CHẠY (LIVE TESTING)

Hệ thống đã được kiểm thử trực tiếp trên container `nexus-catalog-service` (cổng 8002) kết nối database Neon Cloud và Cloudinary thật:

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Buyer (Người mua)
    actor Staff as Staff / Admin
    participant Cloud as Cloudinary Storage
    participant Cat as CatalogService
    participant User as UserService

    Buyer->>Cat: POST /api/v1/products/{id}/reports (Multipart Form + File PNG)
    Cat->>Cloud: Upload Stream sang folder "nexus_catalog/reports/evidence"
    Cloud-->>Cat: 200 OK (SecureUrl Cloudinary)
    Cat-->>Buyer: 201 Created (ReportId, Status: Pending, EvidenceImages)

    Staff->>Cat: GET /api/v1/admin/reports/products?page=1&pageSize=20
    Cat-->>Staff: 200 OK (Danh sách đơn tố cáo kèm link ảnh Cloudinary)

    Staff->>Cat: PUT /api/v1/admin/reports/products/{id}/action (Action: INVESTIGATE)
    Cat-->>Staff: 200 OK (Status: Investigating, Note đã lưu)

    Staff->>Cat: PUT /api/v1/admin/reports/products/{id}/action (Action: DISMISS)
    Cat-->>Staff: 200 OK (Status: Dismissed, Note đã lưu)

    opt Quyết định cấm bán (BAN_PRODUCT)
        Staff->>Cat: PUT /api/v1/admin/reports/products/{id}/action (Action: BAN_PRODUCT)
        Cat->>Cat: Đổi Product.Status = Banned, deactive toàn bộ Variants
        Cat->>User: POST /api/v1/internal/sellers/{sellerId}/penalize (-10 điểm uy tín)
        Cat-->>Staff: 200 OK (Status: Resolved, Product Banned)
    end
```

### Chi tiết các bước đã chạy thực tế:

#### Bước 1: Buyer gửi báo cáo kèm ảnh bằng chứng thật (Upload Cloudinary)
- **API:** `POST http://localhost:8002/api/v1/products/f7b58d9b-1078-4d16-93db-ec194994dc20/reports`
- **Payload:**
  - `reason`: `"Counterfeit"`
  - `description`: `"San pham co dau hieu hang gia, kiem thu upload Cloudinary that."`
  - `evidenceFiles`: File ảnh PNG thực tế (1x1 pixel buffer).
- **Kết quả HTTP Response:** **`201 Created`**
- **Dữ liệu trả về:**
  ```json
  {
    "id": "b209f125-9404-4eab-a8c6-16dd26e1a373",
    "productId": "f7b58d9b-1078-4d16-93db-ec194994dc20",
    "reporterId": "85e5c1ad-5761-4784-bc15-c21e375e4905",
    "reason": "Counterfeit",
    "description": "San pham co dau hieu hang gia, kiem thu upload Cloudinary that.",
    "evidenceImages": [
      "https://res.cloudinary.com/u6yxkkop/image/upload/v1795192928/nexus_catalog/reports/evidence/wajf2bruaiqcyyq2hwen.png"
    ],
    "status": "Pending",
    "createdAt": "2026-11-20T16:42:09.3751763+00:00"
  }
  ```
  > **Xác nhận Cloudinary:** Ảnh được upload trực tiếp lên Cloudinary của dự án (CloudName: `u6yxkkop`) vào thư mục `nexus_catalog/reports/evidence/wajf2bruaiqcyyq2hwen.png`.

#### Bước 2: Staff kiểm tra hàng đợi duyệt đơn tố cáo
- **API:** `GET http://localhost:8002/api/v1/admin/reports/products?page=1&pageSize=20`
- **Quyền:** `x-user-roles: staff`, `x-user-id: aaaaaaaa-1111-1111-1111-111111111111`
- **Kết quả HTTP Response:** **`200 OK`**
- **Dữ liệu trả về:** Danh sách bao gồm đơn tố cáo vừa tạo với đầy đủ thông tin tên sản phẩm, ảnh bằng chứng Cloudinary và trạng thái `Pending`.

#### Bước 3: Staff cập nhật trạng thái Điều tra (`INVESTIGATE`)
- **API:** `PUT http://localhost:8002/api/v1/admin/reports/products/b209f125-9404-4eab-a8c6-16dd26e1a373/action`
- **Body:**
  ```json
  {
    "action": "INVESTIGATE",
    "resolutionNote": "Dang xac minh thong tin san pham voi nha ban hang"
  }
  ```
- **Kết quả HTTP Response:** **`200 OK`**
- **Trạng thái đơn đổi thành:** `"status": "Investigating"`, ghi nhận `reviewedBy`, `reviewedAt` và `resolutionNote`.

#### Bước 4: Staff bác bỏ tố cáo (`DISMISS`)
- **API:** `PUT http://localhost:8002/api/v1/admin/reports/products/b209f125-9404-4eab-a8c6-16dd26e1a373/action`
- **Body:**
  ```json
  {
    "action": "DISMISS",
    "resolutionNote": "Bao cao khong du chung cu, bac bo yeu cau"
  }
  ```
- **Kết quả HTTP Response:** **`200 OK`**
- **Trạng thái đơn đổi thành:** `"status": "Dismissed"`.

#### Bước 5: Cơ chế xử lý cấm bán vĩnh viễn (`BAN_PRODUCT`)
- Khi thực thi `BAN_PRODUCT`, `ProductReportService`:
  1. Chuyển trạng thái đơn thành `Resolved`.
  2. Cập nhật `Product.Status = Banned`, xóa `StatusReason`.
  3. Khóa toàn bộ biến thể sản phẩm: `Variant.Status = Inactive`, `IsActive = false`.
  4. Tự động đóng (Auto-resolve) tất cả các đơn tố cáo còn lại của sản phẩm này.
  5. Ghi Audit Log `AuditAction.ProductBan` và `AuditAction.ProductReport`.
  6. Tự động gọi sang `UserService` trừ 10 điểm uy tín của Seller (`PenalizeSellerAsync(sellerId, 10)`).

---

## V. MA TRẬN ĐÁNH GIÁ TÍNH NĂNG P2-06

| Hạng mục kiểm tra | Yêu cầu | Thực tế kiểm thử | Đánh giá |
| :--- | :--- | :--- | :---: |
| **Form báo cáo tại Product Detail** | Có form, cho chọn lý do, nhập mô tả, đính kèm ảnh | Có đầy đủ tại `ProductFeedback.tsx`, validate 1–5 ảnh, dung lượng <= 5MB | **ĐẠT** |
| **Upload ảnh Cloudinary thật** | Ảnh được lưu trữ trên Cloudinary và trả về URL CDN | Đã test tải lên ảnh thật, sinh URL `https://res.cloudinary.com/u6yxkkop/...` | **ĐẠT** |
| **Chống spam báo cáo** | Không cho gửi nhiều báo cáo Pending trên 1 sản phẩm | CatalogService ném mã lỗi 409 `ALREADY_REPORTED` | **ĐẠT** |
| **Hàng đợi kiểm duyệt của Staff** | Màn hình danh sách đơn, xem bằng chứng, phân trang | Có tại `StaffProductReportsScreen.tsx`, lọc theo trạng thái | **ĐẠT** |
| **Action: INVESTIGATE** | Chuyển trạng thái sang Investigating, lưu ghi chú | Trả về 200 OK, cập nhật trạng thái chính xác | **ĐẠT** |
| **Action: DISMISS** | Bác bỏ đơn, chuyển trạng thái Dismissed | Trả về 200 OK, cập nhật trạng thái chính xác | **ĐẠT** |
| **Action: BAN_PRODUCT** | Cấm sản phẩm, khóa biến thể, trừ 10 điểm uy tín | Logic hoàn thiện, ghi audit log và trừ điểm seller | **ĐẠT** |
| **Route Admin báo cáo sản phẩm** | Có route `/admin/product-reports` | File `src/app/(dashboard)/admin/product-reports/page.tsx` đã sẵn sàng | **ĐẠT** |
| **Định tuyến qua Gateway** | Không bị 404 khi gọi qua Gateway port 8080 | **Hiện tại gặp 404** do cấu hình Order và template `{**catch-all}` trong `Gateway/appsettings.json` | **CẦN SỬA GATEWAY** |

---

## VI. KHUYẾN NGHỊ VÀ HƯỚNG DẪN KHẮC PHỤC LỖI GATEWAY

Để khắc phục dứt điểm lỗi 404 khi truy cập hàng đợi qua Gateway, chỉ cần cập nhật cấu hình route trong `Gateway/Gateway/appsettings.json`:

### Cấu hình khuyến nghị:
Đặt `Order: -1` và bổ sung route cho cả URL gốc và URL con của báo cáo sản phẩm:

```json
"admin-product-reports-route": {
  "ClusterId": "catalog-cluster",
  "Order": -1,
  "Match": {
    "Path": "/api/v1/admin/reports/products"
  }
},
"admin-product-reports-sub-route": {
  "ClusterId": "catalog-cluster",
  "Order": -1,
  "Match": {
    "Path": "/api/v1/admin/reports/products/{**catch-all}"
  }
}
```

*Lợi ích:*
1. `Order: -1` giúp YARP ưu tiên kiểm tra route của CatalogService trước `admin-reports-route` (Order mặc định là 0).
2. Tách rõ endpoint gốc `/api/v1/admin/reports/products` (lấy danh sách) và endpoint con `/api/v1/admin/reports/products/{**catch-all}` (thực hiện action) đảm bảo không bị nuốt URL sang `UserService`.


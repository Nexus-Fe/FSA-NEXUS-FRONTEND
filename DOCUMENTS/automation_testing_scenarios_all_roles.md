# KỊCH BẢN KIỂM THỬ TỰ ĐỘNG TOÀN DIỆN CHO TẤT CẢ CÁC ROLE (NEXUS E-COMMERCE & AUCTION PLATFORM)

> **Mã tài liệu:** `NEXUS-AUTO-TEST-PLAN-ALL-ROLES`  
> **Phiên bản:** `1.0.0 - Comprehensive Master Test Suite`  
> **Dự án:** NEXUS E-Commerce & Real-time Auction System (`FE-Nexus` / `FSA-NEXUS-FRONTEND` & `Nexus-BE`)  
> **Cơ chế kiểm thử:** Playwright E2E Browser Testing, API Contract / Integration Testing, Component & Unit Rules Testing  
> **Ngày lập:** 28/11/2026  
> **Phạm vi:** 100% các Role trong hệ thống: **Guest (Public)**, **Buyer (Khách hàng)**, **Seller (Người bán)**, **Staff (Vận hành)**, **Admin (Quản trị viên tối cao)** và **Ma trận Bảo mật Phân quyền (RBAC)**.

---

## MỤC LỤC
1. [TỔNG QUAN HỆ THỐNG VÀ CHIẾN LƯỢC KIỂM THỬ](#1-tổng-quan-hệ-thống-và-chiến-lược-kiểm-thử)
2. [MA TRẬN DỮ LIỆU VÀ TÀI KHOẢN MÔI TRƯỜNG TEST](#2-ma-trận-dữ-liệu-và-tài-khoản-môi-trường-test)
3. [ROLE 0: GUEST / PUBLIC (KHÁCH CHƯA ĐĂNG NHẬP)](#3-role-0-guest--public-khách-chưa-đăng-nhập)
4. [ROLE 1: BUYER (NGƯỜI MUA HÀNG)](#4-role-1-buyer-người-mua-hàng)
5. [ROLE 2: SELLER (NGƯỜI BÁN HÀNG)](#5-role-2-seller-người-bán-hàng)
6. [ROLE 3: STAFF (NHÂN VIÊN VẬN HÀNH & KIỂM DUYỆT)](#6-role-3-staff-nhân-viên-vận-hành--kiểm-duyệt)
7. [ROLE 4: ADMIN (QUẢN TRỊ VIÊN HỆ THỐNG TỐI CAO)](#7-role-4-admin-quản-trị-viên-hệ-thống-tối-cao)
8. [CROSS-CUTTING: MA TRẬN BẢO MẬT PHÂN QUYỀN (STRICT RBAC & ROLE GATE)](#8-cross-cutting-ma-trận-bảo-mật-phân-quyền-strict-rbac--role-gate)
9. [HƯỚNG DẪN THỰC THI & TÍCH HỢP CI/CD](#9-hướng-dẫn-thực-thi--tích-hợp-cicd)

---

## 1. TỔNG QUAN HỆ THỐNG VÀ CHIẾN LƯỢC KIỂM THỬ

### 1.1 Kiến trúc kiểm thử
Hệ thống sàn Nexus kết hợp mô hình Microservices đa dịch vụ (Catalog, Commerce, Fulfillment, Auction, Wallet, Notification, User, Log) với API Gateway (`:8000` / `:8080`) và Frontend Next.js App Router (`:3000` / `:3100`).

```mermaid
flowchart TD
    subgraph Automation_Test_Runner ["Playwright / Node Test Engine"]
        E2E["Playwright E2E (Trình duyệt thực tế)"]
        API["API Integration Runner"]
        UNIT["Unit & Rule Engine"]
    end

    subgraph Roles_Under_Test ["Phạm vi kiểm thử 4 Roles + Public"]
        GUEST["0. Guest / Public"]
        BUYER["1. Buyer Portal"]
        SELLER["2. Seller Portal"]
        STAFF["3. Staff Portal"]
        ADMIN["4. Admin Portal"]
        RBAC["5. Strict RBAC Gatekeeper"]
    end

    subgraph System_Endpoints ["Hệ thống Nexus"]
        FE["Next.js Frontend (FSA-NEXUS-FRONTEND)"]
        GW["API Gateway (Ocelot/YARP)"]
        BE["Nexus Microservices Cluster"]
        GHN["GHN Sandbox API"]
    end

    Automation_Test_Runner --> Roles_Under_Test
    Roles_Under_Test --> FE
    FE --> GW --> BE
    BE --> GHN
```

### 1.2 Phân loại kịch bản kiểm thử (Test Levels & Tags)
- **[CRITICAL] P0**: Luồng nghiệp vụ xương sống (Đăng nhập, Tạo đơn Checkout, Đặt cọc Đấu giá, Duyệt rút tiền, Phân quyền RBAC).
- **[HIGH] P1**: Các tính năng chức năng chính (Bộ lọc tìm kiếm, Áp mã giảm giá, In vận đơn, Đổi trạng thái GHN, Đăng sản phẩm).
- **[MEDIUM] P2**: Nghiệp vụ bổ trợ và kiểm tra hiển thị (Xem chi tiết, Báo cáo, Đánh giá, Xem danh sách thông báo, Phân trang).

---

## 2. MA TRẬN DỮ LIỆU VÀ TÀI KHOẢN MÔI TRƯỜNG TEST

| Role | Định danh tài khoản (Email mẫu) | Password mẫu | Quyền hạn / Dữ liệu khởi tạo sẵn |
| :--- | :--- | :--- | :--- |
| **Guest** | *Không cần đăng nhập* | N/A | Khách vãng lai, duyệt Catalog, xem sàn |
| **Buyer** | `test_buyer@nexus.local` | `P@ssword123!` | Đã có địa chỉ GHN HCM, Số dư ví 5.000.000 VNĐ |
| **New Buyer**| `new_buyer@nexus.local` | `P@ssword123!` | Tài khoản mới tinh chưa kích hoạt Seller |
| **Seller** | `test_seller@nexus.local` | `P@ssword123!` | Đã được Staff duyệt, kho hàng HCM, có SKU tồn kho > 50 |
| **Staff** | `test_staff@nexus.local` | `P@ssword123!` | Role `SupportStaff` / `Staff`, truy cập portal `/staff` |
| **Admin** | `test_admin@nexus.local` | `P@ssword123!` | Role `Administrator` / `Admin`, truy cập portal `/admin` |

### Dữ liệu GHN Mock / Staging cố định
- **Tỉnh/Thành**: Hồ Chí Minh (`ProvinceID = 202`)
- **Quận/Huyện**: Quận 1 (`DistrictID = 1442`)
- **Phường/Xã**: Phường Bến Nghé (`WardCode = "20101"`)

---

## 3. ROLE 0: GUEST / PUBLIC (KHÁCH CHƯA ĐĂNG NHẬP)

### Mục tiêu:
Xác thực người dùng vãng lai có thể khám phá sản phẩm, tìm kiếm, xem đấu giá công khai, đăng ký tài khoản mới và điều hướng chuẩn xác mà không bị lỗi crash hoặc lộ route riêng tư.

| Case ID | Tính năng / URL | Các bước thực hiện (Test Steps) | Kết quả kỳ vọng (Expected Assertions) | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_PUB_01** | Landing Page (`/`) | 1. Truy cập `/`<br>2. Kiểm tra Header Nav, Hero Banner, Danh mục nổi bật, Sản phẩm mới | - HTTP 200, hiển thị đầy đủ Topbar & Footer<br>- Nút "Đăng nhập", "Đăng ký" hiển thị rõ<br>- Không có lỗi JS Console | **P0** |
| **TC_PUB_02** | Catalog Listing (`/catalog`) | 1. Vào `/catalog`<br>2. Chọn bộ lọc danh mục<br>3. Tìm kiếm theo từ khóa "áo"<br>4. Lọc theo khoảng giá | - Danh sách sản phẩm cập nhật theo query URL `?category=...&q=...`<br>- Grid sản phẩm hiển thị ảnh, tên, giá tiền format VNĐ | **P1** |
| **TC_PUB_03** | Product Detail (`/catalog/[id]`) | 1. Nhấp vào 1 sản phẩm bất kỳ<br>2. Xem ảnh, mô tả, thông tin shop<br>3. Chọn biến thể (Màu, Size)<br>4. Nhấp "Thêm vào giỏ" | - Hiển thị đúng thông tin SKU<br>- Chặn hành động thêm giỏ và chuyển hướng hoặc popup yêu cầu đăng nhập `/login` | **P0** |
| **TC_PUB_04** | Shop Directory & Profile (`/shops`, `/shops/[id]`) | 1. Vào danh sách shop `/shops`<br>2. Tìm shop theo tên<br>3. Bấm vào chi tiết shop `/shops/[id]` | - Xem được hồ sơ shop, đánh giá sao, danh sách sản phẩm thuộc shop đó | **P2** |
| **TC_PUB_05** | Public Auctions (`/auctions`) | 1. Truy cập `/auctions`<br>2. Lọc theo trạng thái: Sắp diễn ra, Đang diễn ra, Đã kết thúc | - Card đấu giá hiển thị đếm ngược thời gian thực (Countdown Timer), giá khởi điểm, bước giá | **P1** |
| **TC_PUB_06** | Auction Room - Guest (`/auctions/[id]`) | 1. Vào chi tiết 1 phiên đấu giá đang chạy<br>2. Nhập mức giá đấu thầu và bấm "Đặt giá" | - Guest chỉ được xem lịch sử trả giá (Leaderboard)<br>- Nút Đặt giá yêu cầu đăng nhập (`Redirect to /login?returnUrl=...`) | **P0** |
| **TC_PUB_07** | User Register (`/register`) | 1. Vào `/register`<br>2. Nhập thông tin: Họ tên, Email mới, Mật khẩu, Số điện thoại<br>3. Bấm "Đăng ký" | - Form validation kiểm tra độ dài mật khẩu, định dạng email<br>- Đăng ký thành công, nhận thông báo kích hoạt/đăng nhập | **P0** |
| **TC_PUB_08** | User Login (`/login`) | 1. Vào `/login`<br>2. Nhập sai mật khẩu -> Kiểm tra thông báo lỗi<br>3. Nhập đúng tài khoản Buyer -> Bấm "Đăng nhập" | - Báo lỗi khi sai credential (`401 Unauthorized`)<br>- Đăng nhập đúng: Lưu Session/Token, chuyển hướng về trang chủ hoặc returnUrl | **P0** |
| **TC_PUB_09** | Forgot Password (`/account/forgot-password`) | 1. Vào `/account/forgot-password`<br>2. Nhập email hợp lệ -> Bấm "Gửi mã" | - Hiển thị countdown OTP cooldown<br>- Thông báo đã gửi hướng dẫn đặt lại mật khẩu | **P2** |

---

## 4. ROLE 1: BUYER (NGƯỜI MUA HÀNG)

### Mục tiêu:
Kiểm thử toàn bộ hành trình mua sắm của khách hàng: Giỏ hàng, Voucher Shopee-style, Phí ship GHN, Thanh toán Ví/Stripe, Đấu giá, Quản lý đơn hàng, Đánh giá và Khiếu nại hoàn tiền.

| Case ID | Tính năng / URL | Các bước thực hiện (Test Steps) | Kết quả kỳ vọng (Expected Assertions) | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_BUY_01** | Quản lý sổ địa chỉ GHN (`/account/addresses`) | 1. Đăng nhập Buyer<br>2. Vào `/account/addresses`<br>3. Thêm địa chỉ mới: Chọn Tỉnh HCM, Quận 1, Phường Bến Nghé, số nhà<br>4. Đặt làm địa chỉ mặc định | - Dropdown load đúng danh sách GHN 3 cấp<br>- Lưu thành công, địa chỉ có tag `Mặc định`<br>- Dữ liệu lưu đúng ProvinceID, DistrictID, WardCode | **P0** |
| **TC_BUY_02** | Thêm sản phẩm vào giỏ (`/catalog/[id]` $\rightarrow$ `/buyer/cart`) | 1. Xem sản phẩm có sẵn hàng<br>2. Chọn số lượng 2<br>3. Nhấp "Thêm vào giỏ hàng"<br>4. Vào `/buyer/cart` | - Icon giỏ hàng tăng số lượng badge<br>- Trong giỏ hàng hiển thị đúng Item, đơn giá, số lượng, nhóm theo Shop người bán | **P0** |
| **TC_BUY_03** | Thao tác giỏ hàng & Chọn mục (Cart Selection) | 1. Tại `/buyer/cart`, tăng/giảm số lượng SKU<br>2. Tích chọn toàn bộ sản phẩm của Shop A<br>3. Bỏ chọn Shop B | - Tự động tính lại Tạm tính (Subtotal) ngay lập tức theo các item được tick chọn<br>- Số lượng tồn kho được validate, không cho vượt quá max stock | **P1** |
| **TC_BUY_04** | Áp dụng Voucher & Hard Block (`/buyer/cart`, `/buyer/checkout`) | 1. Nhập mã giảm giá sàn (Platform Voucher)<br>2. Nhập mã giảm giá shop (Shop Voucher)<br>3. Thử áp dụng mã chưa đủ điều kiện chi tiêu tối thiểu | - Hệ thống tính đúng chiết khấu theo thứ tự ưu tiên (Shop -> Sàn -> Freeship)<br>- Mã không đủ điều kiện bị Hard-Block và hiện thông báo lỗi rõ ràng | **P0** |
| **TC_BUY_05** | Quy trình Đặt hàng & Tính ship GHN (`/buyer/checkout`) | 1. Từ giỏ hàng bấm "Mua hàng" sang `/buyer/checkout`<br>2. Kiểm tra địa chỉ giao hàng mặc định<br>3. Xem phí vận chuyển GHN tự động tính<br>4. Chọn phương thức thanh toán: Ví Nexus (Wallet) | - API GHN trả về phí ship hợp lệ theo trọng lượng/khoảng cách<br>- Tách thành các Sub-order theo từng shop riêng biệt<br>- Tổng thanh toán = Tiền hàng + Phí ship - Giảm giá | **P0** |
| **TC_BUY_06** | Tạo đơn thanh toán bằng Ví Nexus | 1. Đảm bảo số dư ví đủ tiền<br>2. Nhấp "Đặt hàng ngay"<br>3. Xác nhận thanh toán | - Hệ thống trừ tiền ví chính xác<br>- Đơn hàng chuyển trạng thái `Processing` / `Confirmed`<br>- Điều hướng sang trang hoàn tất thành công | **P0** |
| **TC_BUY_07** | Tạo đơn khi số dư Ví không đủ | 1. Số dư ví nhỏ hơn tổng thanh toán<br>2. Chọn thanh toán Ví -> Nhấp "Đặt hàng ngay" | - Hệ thống chặn tạo đơn, cảnh báo "Số dư ví không đủ"<br>- Cung cấp nút chuyển nhanh sang Nạp tiền ví (`/buyer/wallet/top-up`) | **P1** |
| **TC_BUY_08** | Lịch sử đơn hàng & Chi tiết Sub-order (`/buyer/orders`, `/buyer/orders/[id]`) | 1. Vào `/buyer/orders`<br>2. Lọc đơn theo tab: Chờ thanh toán, Chờ lấy hàng, Đang giao, Đã giao, Đã hủy<br>3. Bấm vào chi tiết sub-order `/buyer/orders/[id]/sub-orders/[subOrderId]` | - Hiển thị mã vận đơn GHN tracking code<br>- Xem lịch sử hành trình kiện hàng, danh sách sản phẩm của từng shop | **P1** |
| **TC_BUY_09** | Hủy đơn hàng khi chưa lấy hàng | 1. Chọn đơn ở trạng thái `Pending` / `Confirmed`<br>2. Nhấp "Hủy đơn hàng"<br>3. Chọn lý do hủy | - Đơn chuyển trạng thái `Cancelled`<br>- Tiền được hoàn trả tự động vào Ví Nexus (Refund transaction)<br>- Hoàn trả số lượng tồn kho sản phẩm | **P0** |
| **TC_BUY_10** | Đánh giá sản phẩm đã mua (`/buyer/orders/[id]/review`) | 1. Chọn đơn hàng trạng thái `Delivered`<br>2. Nhấp "Đánh giá sản phẩm"<br>3. Chọn số sao (1-5), nhập bình luận, upload ảnh | - Đánh giá được lưu thành công, chờ hoặc hiển thị ngay trên trang chi tiết sản phẩm<br>- Không cho phép đánh giá lại lần 2 | **P2** |
| **TC_BUY_11** | Yêu cầu trả hàng / Hoàn tiền (`/buyer/refunds`) | 1. Chọn đơn hàng gặp sự cố<br>2. Gửi yêu cầu hoàn tiền: Nhập lý do, đính kèm bằng chứng ảnh/video | - Yêu cầu chuyển trạng thái `Pending Staff Review`<br>- Xuất hiện trong danh sách quản lý hoàn tiền của Buyer | **P1** |
| **TC_BUY_12** | Đặt cọc tham gia Đấu giá (`/auctions/[id]` $\rightarrow$ `/buyer/deposits`) | 1. Chọn phiên đấu giá yêu cầu cọc 500.000 VNĐ<br>2. Bấm "Đặt cọc tham gia"<br>3. Xác nhận cọc từ Ví | - Số dư ví bị khóa (Hold/Freeze) 500.000 VNĐ<br>- Trạng thái tài khoản: Đã đủ điều kiện đấu giá<br>- Ghi nhận vào sổ tiền cọc `/buyer/deposits` | **P0** |
| **TC_BUY_13** | Đặt giá thầu thời gian thực (Real-time Bidding) | 1. Vào phòng đấu giá đang diễn ra<br>2. Nhập giá thầu = Giá hiện tại + 1 Bước giá<br>3. Nhấp "Trả giá" | - Webhook/SignalR cập nhật bảng Leaderboard ngay lập tức<br>- Tên người mua dẫn đầu phiên đấu giá<br>- Trả giá thấp hơn mức tối thiểu bị chặn ngay tại client | **P0** |
| **TC_BUY_14** | Thắng đấu giá & Thanh toán đơn đấu giá (`/buyer/auction-orders`) | 1. Phiên đấu giá kết thúc, Buyer là người trả giá cao nhất<br>2. Vào `/buyer/auction-orders`<br>3. Chọn đơn thắng đấu giá -> Nhấp "Thanh toán"<br>4. Tiền cọc được đối trừ vào tổng giá trị đơn | - Số tiền thanh toán = Giá thắng - Tiền cọc đã đóng<br>- Tạo thành công đơn hàng đấu giá, chuyển sang Seller chuẩn bị hàng | **P0** |
| **TC_BUY_15** | Nạp tiền vào Ví (`/buyer/wallet/top-up`) | 1. Vào `/buyer/wallet/top-up`<br>2. Chọn số tiền 1.000.000 VNĐ<br>3. Chọn cổng thanh toán (VNPay / Stripe Test)<br>4. Hoàn tất thanh toán sandbox | - Webhook xác nhận giao dịch thành công<br>- Số dư ví tăng thêm 1.000.000 VNĐ ngay tức thì<br>- Có bản ghi lịch sử nạp tiền | **P0** |
| **TC_BUY_16** | Đăng ký trở thành Người bán (`/buyer/become-seller`) | 1. Tài khoản buyer mới vào `/buyer/become-seller`<br>2. Nhập tên Shop, Hotline, Địa chỉ kho hàng GHN, Số CCCD/Mã số thuế<br>3. Upload giấy tờ kinh doanh -> Gửi hồ sơ | - Hồ sơ được lưu với trạng thái `Pending Approval`<br>- Thông báo gửi Staff xét duyệt thành công | **P1** |

---

## 5. ROLE 2: SELLER (NGƯỜI BÁN HÀNG)

### Mục tiêu:
Kiểm thử toàn bộ nghiệp vụ của Chủ Shop: Quản lý thông tin Shop & Kho, Đăng bán sản phẩm thường và đấu giá, Quản lý kho hàng thông minh, Xử lý đơn hàng, In vận đơn GHN, Quản lý Voucher và Rút tiền doanh thu.

| Case ID | Tính năng / URL | Các bước thực hiện (Test Steps) | Kết quả kỳ vọng (Expected Assertions) | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_SEL_01** | Cấu hình Shop & Kho hàng lấy hàng (`/seller/shop`) | 1. Đăng nhập Seller<br>2. Vào `/seller/shop`<br>3. Cập nhật Tên Shop, Hotline, Chọn địa chỉ kho GHN (Tỉnh, Quận, Phường)<br>4. Lưu thay đổi | - Cập nhật thành công, GHN Shop ID được đồng bộ/ghi nhận<br>- Đơn hàng tạo sau đó sẽ tính phí ship từ tọa độ kho này | **P0** |
| **TC_SEL_02** | Đăng sản phẩm thường mới (`/seller/products/new`) | 1. Vào `/seller/products/new`<br>2. Nhập tên sản phẩm, chọn Danh mục, mô tả chi tiết<br>3. Tạo các biến thể (SKU: Phân loại Màu, Size)<br>4. Nhập giá bán, giá khuyến mãi, số lượng tồn kho<br>5. Upload danh sách ảnh sản phẩm -> Bấm "Đăng bán" | - Validate form đầy đủ (giá > 0, tồn kho >= 0)<br>- Sản phẩm được tạo thành công, chuyển sang trạng thái `Pending Approval` (Chờ Staff duyệt) | **P0** |
| **TC_SEL_03** | Quản lý danh sách sản phẩm (`/seller/products`) | 1. Vào `/seller/products`<br>2. Lọc theo trạng thái: Đang bán, Chờ duyệt, Hết hàng, Bị từ chối<br>3. Thử Bật/Tắt trạng thái hiển thị của 1 SKU | - Danh sách hiển thị đúng phân trang, tìm kiếm theo tên<br>- Thay đổi trạng thái On/Off phản ánh ngay lập tức ra ngoài Catalog | **P1** |
| **TC_SEL_04** | Chỉnh sửa sản phẩm (`/seller/products/[id]/edit`) | 1. Chọn 1 sản phẩm đang có<br>2. Sửa giá bán và bổ sung thêm ảnh<br>3. Nhấp "Lưu thay đổi" | - Cập nhật thành công, không làm đứt gãy các đơn hàng cũ đã đặt | **P1** |
| **TC_SEL_05** | Quản lý tồn kho & Sổ cái kho (`/seller/inventory`) | 1. Vào `/seller/inventory`<br>2. Cập nhật điều chỉnh số lượng tồn kho (Nhập thêm hàng)<br>3. Kiểm tra tab Inventory Ledger | - Tồn kho cập nhật chính xác<br>- Bút toán biến động kho hiển thị rõ nguyên nhân (Nhập hàng, Khách đặt, Khách hủy) | **P1** |
| **TC_SEL_06** | Tạo phiên đấu giá sản phẩm (`/seller/auctions/new`) | 1. Vào `/seller/auctions/new`<br>2. Chọn sản phẩm từ kho đấu giá<br>3. Thiết lập: Giá khởi điểm (1.000.000 VNĐ), Bước giá (50.000 VNĐ), Giá mua ngay (Buy-Now: 3.000.000 VNĐ), Tiền cọc (200.000 VNĐ)<br>4. Đặt thời gian bắt đầu & kết thúc -> Bấm "Tạo phiên đấu giá" | - Hệ thống kiểm tra thời gian hợp lệ (thời gian kết thúc > bắt đầu ít nhất 15 phút)<br>- Khóa số lượng tồn kho tương ứng của sản phẩm<br>- Phiên đấu giá được tạo ở trạng thái `Scheduled` | **P0** |
| **TC_SEL_07** | Quản lý & Xác nhận đơn hàng của Shop (`/seller/orders`) | 1. Có đơn hàng mới từ Buyer<br>2. Vào `/seller/orders`<br>3. Bấm "Xác nhận đơn hàng" | - Trạng thái đơn chuyển từ `Pending` $\rightarrow$ `Confirmed`<br>- Hiển thị nút "Chuẩn bị hàng & Tạo vận đơn GHN" | **P0** |
| **TC_SEL_08** | Tạo vận đơn GHN & In phiếu giao hàng (`/seller/orders/[id]`) | 1. Tại chi tiết đơn hàng, bấm "Tạo đơn vận chuyển GHN"<br>2. Nhập kích thước kiện hàng (Dài x Rộng x Cao) và trọng lượng (gram)<br>3. Bấm "In vận đơn" (Print Shipping Label) | - Gọi API GHN sinh mã tracking code thực tế (ví dụ: `GHN-XXXXXXXX`)<br>- Mở cửa sổ in phiếu gửi hàng chuẩn khổ A6 có mã vạch barcode | **P0** |
| **TC_SEL_09** | Theo dõi tiến độ vận đơn (`/seller/shipments`) | 1. Vào `/seller/shipments`<br>2. Tra cứu mã vận đơn GHN | - Hiển thị trạng thái hành trình kiện hàng: Chờ lấy hàng, Đang giao, Đã giao | **P1** |
| **TC_SEL_10** | Quản lý Mã giảm giá của Shop (`/seller/coupons`) | 1. Vào `/seller/coupons`<br>2. Tạo mã Voucher mới: Code `SHOPHOT50`, Giảm 50.000 VNĐ, Đơn tối thiểu 300.000 VNĐ, Số lượng 100 lượt<br>3. Kích hoạt mã | - Mã hiển thị trong danh sách Voucher hoạt động của Shop<br>- Khách hàng có thể nhìn thấy và áp dụng khi checkout | **P1** |
| **TC_SEL_11** | Ví người bán & Yêu cầu rút tiền (`/seller/wallet`, `/seller/withdrawals`) | 1. Khi đơn hàng hoàn tất, tiền về Ví doanh thu Seller<br>2. Vào `/seller/wallet`<br>3. Thêm tài khoản ngân hàng thụ hưởng<br>4. Nhập số tiền muốn rút -> Bấm "Gửi yêu cầu rút tiền" | - Kiểm tra số dư khả dụng<br>- Tạo yêu cầu rút tiền trạng thái `Pending Approval`<br>- Số dư khả dụng bị trừ tạm thời chờ Staff xét duyệt | **P0** |
| **TC_SEL_12** | Quản lý đánh giá khách hàng (`/seller/reviews`) | 1. Vào `/seller/reviews`<br>2. Xem phản hồi từ khách<br>3. Gửi câu trả lời phản hồi khách hàng | - Phản hồi của Shop hiển thị ngay dưới đánh giá của khách trên trang sản phẩm | **P2** |

---

## 6. ROLE 3: STAFF (NHÂN VIÊN VẬN HÀNH & KIỂM DUYỆT)

### Mục tiêu:
Kiểm thử toàn bộ bảng điều khiển vận hành của Staff: Kiểm duyệt sản phẩm, Phê duyệt hồ sơ người bán, Xử lý khiếu nại báo cáo, Kiểm duyệt đánh giá xấu/toxic, Duyệt rút tiền và Giám sát phiên đấu giá.

| Case ID | Tính năng / URL | Các bước thực hiện (Test Steps) | Kết quả kỳ vọng (Expected Assertions) | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_STF_01** | Kiểm duyệt sản phẩm mới (`/staff/product-moderation`) | 1. Đăng nhập tài khoản Staff<br>2. Vào `/staff/product-moderation`<br>3. Xem chi tiết sản phẩm chờ duyệt<br>4. Thử nghiệm case 1: Nhấp "Phê duyệt" (Approve)<br>5. Thử nghiệm case 2: Nhấp "Từ chối" (Reject) kèm lý do vi phạm | - Case 1: Sản phẩm chuyển trạng thái `Approved` và xuất hiện công khai trên Catalog<br>- Case 2: Sản phẩm chuyển trạng thái `Rejected`, bắn thông báo lý do về cho Seller | **P0** |
| **TC_STF_02** | Phê duyệt hồ sơ Người bán (`/staff/sellers`, `/staff/sellers/[id]`) | 1. Vào `/staff/sellers`<br>2. Chọn hồ sơ đăng ký mở shop đang `Pending`<br>3. Kiểm tra giấy tờ CCCD, địa chỉ kho<br>4. Bấm "Phê duyệt người bán" | - Tài khoản người dùng được cấp Role `Seller`<br>- Seller có thể truy cập `/seller/*` để mở shop và đăng sản phẩm | **P0** |
| **TC_STF_03** | Khóa tạm thời người bán vi phạm | 1. Tìm kiếm shop vi phạm chính sách<br>2. Nhấp "Đình chỉ hoạt động" (Suspend)<br>3. Nhập thời hạn và lý do | - Shop bị gắn cờ `Suspended`<br>- Toàn bộ sản phẩm của shop bị ẩn khỏi Catalog<br>- Seller không thể tạo đơn hay rút tiền | **P1** |
| **TC_STF_04** | Xử lý yêu cầu Rút tiền (`/staff/withdrawals`) | 1. Vào `/staff/withdrawals`<br>2. Xem danh sách yêu cầu rút tiền của Seller<br>3. Kiểm tra tính hợp lệ số dư và số tài khoản ngân hàng<br>4. Nhấp "Phê duyệt chuyển khoản" hoặc "Từ chối" | - Phê duyệt: Bút toán trừ tiền vĩnh viễn khỏi ví, đơn rút tiền thành công `Completed`<br>- Từ chối: Số tiền bị khóa được hoàn trả lại ví khả dụng của Seller | **P0** |
| **TC_STF_05** | Xử lý Báo cáo vi phạm sản phẩm (`/staff/product-reports`) | 1. Vào `/staff/product-reports`<br>2. Xem danh sách báo cáo hàng giả/kém chất lượng từ Buyer<br>3. Xử lý: "Hợp lệ - Gỡ sản phẩm" hoặc "Bác bỏ báo cáo" | - Gỡ sản phẩm: Sản phẩm bị chuyển `Banned`, thông báo cho cả Buyer và Seller<br>- Bác bỏ: Báo cáo chuyển trạng thái `Dismissed` | **P1** |
| **TC_STF_06** | Kiểm duyệt Đánh giá sản phẩm (`/staff/product-reviews`) | 1. Vào `/staff/product-reviews`<br>2. Lọc các review bị báo cáo chứa từ ngữ tục tĩu/spam<br>3. Nhấp "Ẩn đánh giá" | - Đánh giá bị ẩn khỏi trang chi tiết sản phẩm công khai | **P2** |
| **TC_STF_07** | Xử lý Tranh chấp Hoàn tiền (`/staff/refunds`) | 1. Vào danh sách yêu cầu hoàn tiền đang tranh chấp giữa Buyer và Seller<br>2. Xem hình ảnh/video bằng chứng cả 2 bên<br>3. Ra phán quyết: "Chấp thuận hoàn tiền cho Buyer" | - Kích hoạt Saga hoàn tiền tự động: Ví Buyer được cộng tiền, trừ tiền người bán | **P0** |
| **TC_STF_08** | Giám sát & Vận hành Đấu giá khẩn cấp (`/staff/auctions`, `/staff/auction-ops`) | 1. Vào `/staff/auction-ops`<br>2. Giám sát các phiên đấu giá đang chạy<br>3. Thực hiện hành động: "Tạm dừng phiên" (Pause) hoặc "Hủy phiên do nghi vấn gian lận" (Terminate) | - Hệ thống lập tức đóng phòng đấu giá<br>- Tự động hoàn trả 100% tiền cọc cho tất cả người tham gia không phạt | **P0** |
| **TC_STF_09** | Quản lý Chế tài & Phạt vi phạm (`/staff/penalties`) | 1. Vào `/staff/penalties`<br>2. Lập biên bản chế tài cho user/shop bùng cọc hoặc giao hàng trễ<br>3. Áp dụng mức trừ điểm uy tín (Reputation score) | - Điểm uy tín của đối tượng bị giảm tương ứng<br>- Cảnh báo gửi đến chuông thông báo của user | **P1** |

---

## 7. ROLE 4: ADMIN (QUẢN TRỊ VIÊN HỆ THỐNG TỐI CAO)

### Mục tiêu:
Kiểm thử toàn quyền quản trị tối cao: Quản trị người dùng & phân quyền Role, Cấu hình danh mục và phí sàn, Đối soát sổ cái tài chính, Ngân sách trợ giá Voucher sàn, Quản lý vận đơn GHN toàn hệ thống và Nhật ký kiểm toán an ninh.

| Case ID | Tính năng / URL | Các bước thực hiện (Test Steps) | Kết quả kỳ vọng (Expected Assertions) | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_ADM_01** | Bảng điều khiển Tổng quan sàn (`/admin/overview`) | 1. Đăng nhập Admin<br>2. Vào `/admin/overview`<br>3. Kiểm tra các chỉ số KPI: Tổng doanh thu, Tổng đơn hàng, Số user mới, Doanh thu đấu giá | - Tải dữ liệu thống kê chính xác, hiển thị biểu đồ trực quan<br>- Không có lỗi gọi API tổng hợp | **P0** |
| **TC_ADM_02** | Quản trị Người dùng & Phân quyền (`/admin/users`, `/admin/users?tab=roles`) | 1. Vào `/admin/users`<br>2. Tìm kiếm user theo email<br>3. Chuyển sang tab phân quyền: Gán thêm quyền `SupportStaff` cho 1 tài khoản<br>4. Khóa (Ban) 1 tài khoản vi phạm | - Cập nhật role thành công vào UserService database<br>- Tài khoản bị ban không thể đăng nhập lại vào hệ thống | **P0** |
| **TC_ADM_03** | Quản lý Cây danh mục sản phẩm (`/admin/categories`) | 1. Vào `/admin/categories`<br>2. Thêm danh mục cha mới "Đồ điện tử cao cấp"<br>3. Thêm danh mục con "Điện thoại gập"<br>4. Chỉnh sửa icon và thứ tự hiển thị | - Cây danh mục cập nhật chính xác<br>- Ngoài trang Catalog hiển thị ngay danh mục mới | **P1** |
| **TC_ADM_04** | Cấu hình Phí sàn & Chính sách nền tảng (`/admin/platform-fee`, `/admin/configs`) | 1. Vào `/admin/platform-fee`<br>2. Điều chỉnh tỷ lệ phần trăm hoa hồng sàn (ví dụ: từ 3% lên 5%)<br>3. Lưu cấu hình | - Cấu hình được lưu vào database<br>- Các đơn hàng hoàn tất sau đó sẽ trích đúng 5% vào ví doanh thu của sàn | **P0** |
| **TC_ADM_05** | Quản lý Ngân sách Trợ giá Voucher Sàn (`/admin/subsidy-budgets`, `/admin/coupons`) | 1. Vào `/admin/subsidy-budgets`<br>2. Khởi tạo ngân sách trợ giá chiến dịch mùa hè: 50.000.000 VNĐ<br>3. Tạo voucher sàn trích từ ngân sách này | - Số dư ngân sách giảm dần khi người mua áp mã thành công<br>- Ngân sách hết sẽ tự động vô hiệu hóa mã giảm giá | **P1** |
| **TC_ADM_06** | Đối soát Sổ cái Tài chính (`/admin/ledger`, `/admin/ledger/transactions`, `/admin/ledger/journal`) | 1. Vào `/admin/ledger`<br>2. Kiểm tra tính cân đối kép (Double-entry Balance): Tổng Có = Tổng Nợ<br>3. Tra cứu lịch sử bút toán journal của một mã đơn hàng cụ thể | - Bảng cân đối tài khoản không bị lệch (Discrepancy = 0)<br>- Xem chi tiết luồng tiền: Khách trả $\rightarrow$ Ví trung gian $\rightarrow$ Trừ phí sàn $\rightarrow$ Tiền về ví Shop | **P0** |
| **TC_ADM_07** | Quản lý Vận đơn GHN Toàn sàn & Mô phỏng (`/admin/shipments`) | 1. Vào `/admin/shipments`<br>2. Lọc danh sách vận đơn GHN theo trạng thái<br>3. Sử dụng công cụ Shipment Simulator: Kích hoạt webhook mô phỏng trạng thái "Giao hàng thành công" (Delivered) | - Hệ thống nhận webhook và cập nhật trạng thái đơn hàng sang `Delivered`<br>- Kích hoạt giải phóng tiền cọc/tiền hàng cho người bán theo đúng quy trình | **P0** |
| **TC_ADM_08** | Cấu hình tham số Đấu giá sàn (`/admin/auction-configs`) | 1. Vào `/admin/auction-configs`<br>2. Thiết lập: Tỷ lệ tiền cọc tối thiểu (10%), Thời gian gia hạn tự động khi có bid phút chót (Anti-sniping: 2 phút)<br>3. Lưu cấu hình | - Hệ thống áp dụng ngay quy tắc gia hạn thời gian cho các phiên đấu giá đang chạy | **P1** |
| **TC_ADM_09** | Nhật ký Kiểm toán An ninh (`/admin/audit-logs`, `/admin/security-alerts`) | 1. Vào `/admin/audit-logs`<br>2. Kiểm tra log các hành động nhạy cảm: Đổi role, Duyệt rút tiền, Chỉnh sửa cấu hình sàn<br>3. Kiểm tra cảnh báo bảo mật brute-force hoặc đăng nhập bất thường | - Log ghi nhận đầy đủ IP, User ID, Timestamp, Action và Payload thay đổi | **P1** |

---

## 8. CROSS-CUTTING: MA TRẬN BẢO MẬT PHÂN QUYỀN (STRICT RBAC & ROLE GATE)

### Mục tiêu:
Đảm bảo tính cô lập tuyệt đối (Strict Isolation) giữa các Portal. **Admin và Staff tuyệt đối không được truy cập chéo hoặc truy cập vào trang Buyer/Seller**, ngược lại **Buyer/Seller tuyệt đối không thể truy cập vào trang quản trị Staff/Admin**.

```mermaid
graph TD
    classDef admin fill:#dc2626,stroke:#991b1b,color:#fff;
    classDef staff fill:#ea580c,stroke:#c2410c,color:#fff;
    classDef seller fill:#2563eb,stroke:#1d4ed8,color:#fff;
    classDef buyer fill:#16a34a,stroke:#15803d,color:#fff;
    classDef blocked fill:#475569,stroke:#334155,color:#fff;

    ADMIN_USER["Admin User"]:::admin
    STAFF_USER["Staff User"]:::staff
    SELLER_USER["Seller User"]:::seller
    BUYER_USER["Buyer User"]:::buyer

    ADMIN_PORTAL["/admin/*"]:::admin
    STAFF_PORTAL["/staff/*"]:::staff
    SELLER_PORTAL["/seller/*"]:::seller
    BUYER_PORTAL["/buyer/*"]:::buyer

    ADMIN_USER -->|ALLOWED| ADMIN_PORTAL
    ADMIN_USER -.->|BLOCKED 403/Redirect| STAFF_PORTAL
    ADMIN_USER -.->|BLOCKED 403/Redirect| SELLER_PORTAL
    ADMIN_USER -.->|BLOCKED 403/Redirect| BUYER_PORTAL

    STAFF_USER -->|ALLOWED| STAFF_PORTAL
    STAFF_USER -.->|BLOCKED 403/Redirect| ADMIN_PORTAL
    STAFF_USER -.->|BLOCKED 403/Redirect| SELLER_PORTAL
    STAFF_USER -.->|BLOCKED 403/Redirect| BUYER_PORTAL

    SELLER_USER -->|ALLOWED| SELLER_PORTAL
    SELLER_USER -->|ALLOWED| BUYER_PORTAL
    SELLER_USER -.->|BLOCKED 403/Redirect| ADMIN_PORTAL
    SELLER_USER -.->|BLOCKED 403/Redirect| STAFF_PORTAL

    BUYER_USER -->|ALLOWED| BUYER_PORTAL
    BUYER_USER -.->|BLOCKED 403/Redirect| SELLER_PORTAL
    BUYER_USER -.->|BLOCKED 403/Redirect| STAFF_PORTAL
    BUYER_USER -.->|BLOCKED 403/Redirect| ADMIN_PORTAL
```

| Case ID | Tài khoản đăng nhập | Cố gắng truy cập URL | Kết quả bảo mật bắt buộc | Mức độ |
| :--- | :--- | :--- | :--- | :---: |
| **TC_SEC_01** | Chưa đăng nhập (Guest) | `/admin/*`, `/staff/*`, `/seller/*`, `/buyer/*` | Chặn truy cập $\rightarrow$ Chuyển hướng về `/login?returnUrl=...` | **P0** |
| **TC_SEC_02** | Buyer thông thường | `/admin/overview`, `/admin/users` | Chặn truy cập (HTTP 403 hoặc tự động điều hướng về `/`) | **P0** |
| **TC_SEC_03** | Buyer thông thường | `/staff/withdrawals`, `/staff/product-moderation`| Chặn truy cập (HTTP 403 hoặc tự động điều hướng về `/`) | **P0** |
| **TC_SEC_04** | Buyer chưa được duyệt Seller | `/seller/products`, `/seller/orders` | Chặn truy cập $\rightarrow$ Chuyển hướng sang trang đăng ký `/buyer/become-seller` | **P0** |
| **TC_SEC_05** | Seller đã kích hoạt | `/admin/*`, `/staff/*` | Chặn truy cập hoàn toàn (HTTP 403 Forbidden) | **P0** |
| **TC_SEC_06** | Staff vận hành | `/admin/*` | Chặn truy cập $\rightarrow$ Giữ nguyên trong Portal `/staff/auctions` | **P0** |
| **TC_SEC_07** | Staff vận hành | `/seller/*`, `/buyer/*` | Chặn truy cập (Strict Separation: Staff chỉ vận hành, không mua sắm) | **P0** |
| **TC_SEC_08** | Admin tối cao | `/staff/*`, `/seller/*`, `/buyer/*` | Chặn truy cập (Strict Separation: Admin chỉ quản trị, không thao tác user thường) | **P0** |
| **TC_SEC_09** | Bất kỳ User nào | Giả mạo Token / Token hết hạn (Expired JWT) | Tự động gọi API Refresh Token, nếu thất bại hủy phiên và yêu cầu login lại | **P0** |

---

## 9. HƯỚNG DẪN THỰC THI & TÍCH HỢP CI/CD

### 9.1 Các lệnh chạy kiểm thử

#### 1. Kiểm tra tính toàn vẹn mã nguồn & Kiểu dữ liệu (Static checks)
```bash
# Typecheck toàn bộ dự án
npm run typecheck

# Linter kiểm tra quy chuẩn mã nguồn
npm run lint
```

#### 2. Kiểm thử Unit Rules & Nghiệp vụ cốt lõi
```bash
# Kiểm tra phân quyền Role Routing & Session
node --experimental-transform-types --loader ./tests/alias-loader.mjs --test tests/role-routing.test.mjs tests/api-client-session.test.mjs

# Kiểm tra quy tắc giỏ hàng & tính toán Voucher
node --experimental-transform-types --loader ./tests/alias-loader.mjs --test tests/cart-selection.test.mjs tests/checkout-outcome.test.mjs

# Kiểm tra quy tắc địa chỉ GHN & Vận chuyển
node --experimental-transform-types --loader ./tests/alias-loader.mjs --test tests/ghn-address.test.mjs tests/carrier-errors.test.mjs

# Kiểm tra logic đấu giá thời gian thực
node --experimental-transform-types --loader ./tests/alias-loader.mjs --test tests/auction-bid-leaderboard.test.mjs tests/auction-ops.test.mjs
```

#### 3. Kiểm thử Tự động E2E trên Trình duyệt thực tế (Playwright)
```bash
# Cung cấp biến môi trường và chạy suite E2E
$env:E2E_BASE_URL="http://localhost:3000"
$env:E2E_API_URL="http://localhost:8080"
$env:E2E_PASSWORD="YourTestPassword"
$env:E2E_SELLER_EMAIL="test_seller@nexus.local"
$env:E2E_BUYER_EMAIL="test_buyer@nexus.local"
npm run test:e2e
```

### 9.2 Báo cáo đầu ra (Test Deliverables)
1. Kết quả Pass/Fail chi tiết theo từng file JSON trong thư mục `tests/e2e/results/`.
2. Báo cáo chụp màn hình tự động (Artifact Screenshots) khi có bất kỳ bước nào bị `FAILED`.
3. Bảng tổng kết nghiệm thu chất lượng theo 4 Cổng kiểm định đã định nghĩa trong `DESIGN.md`.

---
*Tài liệu được khởi tạo và đồng bộ tự động với codebase Nexus Frontend & Backend.*


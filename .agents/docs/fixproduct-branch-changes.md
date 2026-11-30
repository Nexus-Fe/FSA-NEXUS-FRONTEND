# Thay đổi trên nhánh fixproduct so với dev

Tài liệu tổng hợp các thay đổi mã nguồn trên nhánh fixproduct so với nhánh dev tại kho lưu trữ Nexus-Fe, bao gồm chi tiết từng commit, mục tiêu xử lý, mã nguồn thay đổi và phần phụ thuộc phía backend.

## 1. Description

Nhánh fixproduct tập trung vào ba mục tiêu chính trên giao diện người mua, người bán và quản trị viên:

- Cho phép người mua hủy từng đơn hàng con (sub-order) thay vì hủy toàn bộ đơn hàng mẹ, đồng thời bổ sung hộp thoại xác nhận thể hiện chính xác số tiền hoàn về Ví Nexus và giải phóng tồn kho.
- Khắc phục lỗi bất đồng bộ khi người bán bấm chấp nhận đơn hàng, chặn thao tác bấm đúp liên tục và mở khóa tính năng tạo lại vận đơn khi gặp mã lỗi vận đơn đã tồn tại trên GHN.
- Tinh giản giao diện quản lý vận đơn và giả lập tiến trình giao hàng của quản trị viên tại trang admin shipments: hiển thị thông tin vận đơn, đơn con và mã vận đơn thực tế do GHN cấp; cho phép admin giả lập từng bước vòng đời giao nhận (lấy hàng, đang giao, đã giao, giao lỗi, hoàn hàng) trực tiếp trong hệ thống như webhook từ nhà vận chuyển, phục vụ kiểm thử luồng nghiệp vụ nội bộ.

Phạm vi tác động gồm ba phân hệ: thương mại (commerce), bán hàng (seller/auction) và giao vận quản trị (fulfillment/admin).

## 2. Code changes

### Commit e310fcf: fix: voucher/commerce

Commit này chuẩn hóa luồng hủy đơn hàng con cho người mua và bổ sung thông báo lỗi liên quan đến hủy đơn.

- Bổ sung quy tắc kiểm tra hủy đơn con tại file src/features/commerce/order-rules.ts. Hàm canCancelSubOrder cho phép người mua hủy khi đơn con ở các trạng thái PendingPayment, Paid hoặc PendingConfirmation, với điều kiện người bán chưa xác nhận và đơn chưa phát sinh mã vận đơn.
- Cập nhật giao diện chi tiết đơn hàng tại file src/features/commerce/BuyerCommerceScreens.tsx. Nút hủy cấp đơn hàng mẹ bị gỡ bỏ, thay thế bằng nút hủy riêng cho từng đơn con của từng gian hàng kèm hộp thoại xác nhận. Hộp thoại phân biệt rõ ràng giữa đơn thanh toán qua Ví Nexus (thông báo số tiền thực hoàn) và đơn COD (thông báo nhả tồn kho và voucher).
- Cập nhật màn hình chi tiết đơn con tại file src/features/commerce/SubOrderDetailScreen.tsx. Thêm hộp thoại xác nhận hủy đơn con tương tự và thông báo kết quả qua toast.
- Bổ sung định nghĩa thông báo lỗi tiếng Việt cho mã lỗi ORDER_CANNOT_BE_CANCELLED và SUB_ORDER_CANNOT_BE_CANCELLED tại file src/lib/errors/error-messages.ts.
- Bổ sung bộ kiểm thử đơn vị cho hàm canCancelSubOrder tại file tests/order-rules.test.mjs.

Phụ thuộc backend:
- Endpoint POST /api/v1/sub-orders/{subOrderId}/cancel thuộc CommerceService xử lý hoàn tiền ví, hủy đơn con và giải phóng tồn kho.

### Commit 3fdecbb: fix(seller): prevent double accept and sync shipment already exists state

Commit này xử lý lỗi xung đột khi người bán chấp nhận đơn hàng và đơn đấu giá.

- Thêm chốt chặn biến trạng thái busy tại màn hình danh sách đơn bán và chi tiết đơn bán trong src/features/seller/SellerScreens.tsx. Chốt chặn này ngăn việc gửi nhiều yêu cầu chấp nhận cùng lúc khi mạng chậm hoặc người dùng click liên tiếp.
- Sửa điều kiện hiển thị nút tạo lại vận đơn (canRetryShipment) trong src/features/seller/SellerScreens.tsx và src/features/auction/AuctionOrderSellerActions.tsx. Trước đây, nếu timeline giao hàng trả về lỗi hoặc chưa tải xong, nút tạo lại bị ẩn hoàn toàn khiến người bán không thể thao tác tiếp. Điều kiện mới cho phép hiển thị lại nút bấm khi gặp lỗi từ phía cổng giao vận.
- Tự động gọi tải lại dữ liệu (resource.reload() và timeline.reload()) ngay trong khối xử lý lỗi của thao tác chấp nhận đơn. Nếu backend đã tạo vận đơn thành công trước đó nhưng trả về mã báo trùng, giao diện sẽ tải lại và hiển thị mã vận đơn mới nhất thay vì giữ trạng thái lỗi.
- Cập nhật nội dung thông báo cho mã lỗi SHIPMENT_ALREADY_EXISTS trong src/lib/errors/error-messages.ts, giải thích rõ đơn hàng đã có mã vận đơn và hệ thống đang đồng bộ lại.

Phụ thuộc backend:
- Endpoint POST /api/v1/orders/{orderId}/accept và POST /api/v1/sub-orders/{subOrderId}/shipments/retry của CommerceService và FulfillmentService.

### Commits 72569cb, 850215f, d7498d9: refactor(admin): streamline shipment management to purely internal delivery simulation

Nhóm commit này nâng cấp và tinh giản trang quản lý vận đơn /admin/shipments theo cơ chế giả lập webhook nội bộ.

- Ban đầu tại commit 72569cb, giao diện bổ sung bảng đối soát hai bên giữa hệ thống và cổng GHN cùng cơ chế chuyển trạng thái trực tiếp trên máy chủ GHN.
- Qua khảo sát thực tế và tài liệu API công khai của GHN, các trạng thái vận hành như lấy hàng (picking, picked), đang giao (delivering), đã giao (delivered) chỉ phát sinh từ ứng dụng của bưu tá GHN và được đẩy về hệ thống qua Webhook. API công khai của GHN dành cho đối tác thương mại chỉ cho phép hủy đơn (cancel khi chưa lấy hàng), yêu cầu chuyển hoàn (return) hoặc lưu kho (storing), không có quyền đổi trực tiếp trạng thái đang giao hay đã giao.
- Tại các commit 850215f và d7498d9, giải pháp được chuẩn hóa lại theo đúng nghiệp vụ:
  - Giữ nguyên luồng tạo đơn, tính phí, in phiếu gửi hàng thực tế với cổng GHN.
  - Toàn bộ tiến trình chuyển trạng thái giao nhận sau khi tạo đơn (lấy hàng, đang giao, đã giao, giao lỗi, hoàn hàng) được giao cho quản trị viên giả lập trực tiếp trong hệ thống thông qua endpoint simulate-shipper-status, đóng vai trò như webhook nhận từ GHN.
  - Thiết kế lại khối hiển thị trạng thái trong src/features/admin/AdminShipmentsScreen.tsx thành thẻ tóm tắt gọn gàng, bao gồm trạng thái vận đơn, trạng thái SubOrder, mã vận đơn GHN thực tế và mốc thời gian cập nhật gần nhất, kèm ghi chú giải thích cơ chế giả lập.
  - Gỡ bỏ bộ chọn chế độ (System-first và GHN-first), gỡ bỏ nhánh gọi lệnh đổi trạng thái trực tiếp sang máy chủ GHN, gỡ bỏ các hàm và kiểu dữ liệu thừa (getCarrierLiveStatus, switchCarrierStatus, syncShipmentStatusByTracking) trong src/features/fulfillment/.
  - Cập nhật nút thao tác chính thành "Cập nhật trạng thái giả lập (Webhook GHN)". Khi admin kích hoạt, hệ thống tự động ghi nhật ký sự kiện, cập nhật trạng thái đơn con trong CommerceService và gửi thông báo hoàn tất mà không cần can thiệp lên cổng GHN.
  - Cập nhật kiểu dáng tương ứng trong src/features/admin/AdminShipmentsScreen.css.
  - Tinh giản danh mục điều hướng quản trị trong src/constants/navigation.ts.

Phụ thuộc backend:
- FulfillmentService cung cấp endpoint POST /api/v1/shipments/{trackingNumber}/simulate-shipper-status với quyền truy cập dành cho admin và staff, xử lý cập nhật trạng thái nội bộ, kích hoạt outbox sang CommerceService và thông báo người dùng.

## 3. Files implemented

Danh sách các tệp thay đổi trên nhánh fixproduct so với nhánh dev:

- src/constants/navigation.ts: Tinh giản danh mục điều hướng quản trị.
- src/features/admin/AdminShipmentsScreen.css: Bổ sung kiểu dáng cho thẻ tóm tắt trạng thái vận đơn admin-shipment-status-card, dọn dẹp các lớp CSS cũ.
- src/features/admin/AdminShipmentsScreen.tsx: Chuẩn hóa giao diện quản lý vận đơn, tích hợp thẻ thông tin trạng thái, stepper vòng đời giao hàng và tính năng giả lập webhook GHN cho admin.
- src/features/auction/AuctionOrderSellerActions.tsx: Mở khóa nút thử lại vận đơn đấu giá khi gặp lỗi và tự động tải lại dòng thời gian sau khi chấp nhận đơn.
- src/features/commerce/BuyerCommerceScreens.tsx: Thay thế hủy đơn hàng mẹ bằng hủy đơn con theo shop, tích hợp hộp thoại xác nhận hủy chi tiết.
- src/features/commerce/SubOrderDetailScreen.tsx: Thêm hộp thoại xác nhận hủy đơn con và xử lý thông báo tiền hoàn qua ví.
- src/features/commerce/order-rules.ts: Bổ sung hàm kiểm tra điều kiện hủy đơn con của người mua.
- src/features/seller/SellerScreens.tsx: Thêm cờ chặn bấm đúp khi duyệt đơn và cho phép mở lại nút tạo lại vận đơn khi có lỗi.
- src/lib/errors/error-messages.ts: Bổ sung và chuẩn hóa thông điệp lỗi hủy đơn và vận đơn đã tồn tại.
- tests/order-rules.test.mjs: Bổ sung kịch bản kiểm thử tự động cho quy tắc hủy đơn con.

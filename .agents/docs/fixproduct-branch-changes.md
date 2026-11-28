# Thay đổi trên nhánh fixproduct so với dev

Tài liệu tổng hợp các thay đổi mã nguồn trên nhánh fixproduct so với nhánh dev tại kho lưu trữ Nexus-Fe, bao gồm chi tiết từng commit, mục tiêu xử lý, mã nguồn thay đổi và phần phụ thuộc phía backend.

## 1. Description

Nhánh fixproduct tập trung vào ba mục tiêu chính trên giao diện người mua, người bán và quản trị viên:

- Cho phép người mua hủy từng đơn hàng con (sub-order) thay vì hủy toàn bộ đơn hàng mẹ, đồng thời bổ sung hộp thoại xác nhận thể hiện chính xác tiền hoàn về Ví Nexus và giải phóng tồn kho.
- Khắc phục lỗi bất đồng bộ khi người bán bấm chấp nhận đơn hàng, chặn thao tác bấm đúp liên tục và mở khóa tính năng tạo lại vận đơn khi gặp mã lỗi vận đơn đã tồn tại trên GHN.
- Nâng cấp giao diện quản lý vận đơn và giả lập giao vận của quản trị viên tại trang admin shipments, hỗ trợ tra cứu trực tiếp trạng thái thực tế từ cổng GHN và cung cấp hai chế độ cập nhật độc lập giữa hệ thống và nhà vận chuyển.

Phạm vi tác động gồm ba phân hệ: thương mại (commerce), bán hàng (seller/auction) và giao vận quản trị (fulfillment/admin).

## 2. Code changes

### Commit e310fcf: fix: voucher/commerce

Commit này chuẩn hóa luồng hủy đơn hàng con cho người mua và bổ sung thông báo lỗi liên quan đến hủy đơn.

- Bổ sung quy tắc kiểm tra hủy đơn con tại file `src/features/commerce/order-rules.ts`. Hàm `canCancelSubOrder` cho phép người mua hủy khi đơn con ở các trạng thái PendingPayment, Paid hoặc PendingConfirmation, với điều kiện người bán chưa xác nhận và đơn chưa phát sinh mã vận đơn.
- Cập nhật giao diện chi tiết đơn hàng tại file `src/features/commerce/BuyerCommerceScreens.tsx`. Nút hủy cấp đơn hàng mẹ bị gỡ bỏ, thay thế bằng nút hủy riêng cho từng đơn con của từng gian hàng kèm hộp thoại xác nhận. Hộp thoại phân biệt rõ ràng giữa đơn thanh toán qua Ví Nexus (thông báo số tiền thực hoàn) và đơn COD (thông báo nhả tồn kho và voucher).
- Cập nhật màn hình chi tiết đơn con tại file `src/features/commerce/SubOrderDetailScreen.tsx`. Thêm hộp thoại xác nhận hủy đơn con tương tự và thông báo kết quả qua toast.
- Bổ sung định nghĩa thông báo lỗi tiếng Việt cho mã lỗi `ORDER_CANNOT_BE_CANCELLED` và `SUB_ORDER_CANNOT_BE_CANCELLED` tại file `src/lib/errors/error-messages.ts`.
- Bổ sung bộ kiểm thử đơn vị cho hàm `canCancelSubOrder` tại file `tests/order-rules.test.mjs`.

Phụ thuộc backend:
- Endpoint `POST /api/v1/sub-orders/{subOrderId}/cancel` thuộc CommerceService xử lý hoàn tiền ví, hủy đơn con và giải phóng tồn kho.

### Commit 3fdecbb: fix(seller): prevent double accept and sync shipment already exists state

Commit này xử lý lỗi xung đột khi người bán chấp nhận đơn hàng và đơn đấu giá.

- Thêm chốt chặn biến trạng thái busy (`if (busyId) return;` và `if (!sub || busy) return;`) tại màn hình danh sách đơn bán và chi tiết đơn bán trong `src/features/seller/SellerScreens.tsx`. Chốt chặn này ngăn việc gửi nhiều yêu cầu chấp nhận cùng lúc khi mạng chậm hoặc người dùng click liên tiếp.
- Sửa điều kiện hiển thị nút tạo lại vận đơn (`canRetryShipment`) trong `src/features/seller/SellerScreens.tsx` và `src/features/auction/AuctionOrderSellerActions.tsx`. Trước đây, nếu timeline giao hàng trả về lỗi hoặc chưa tải xong, nút tạo lại bị ẩn hoàn toàn khiến người bán không thể thao tác tiếp. Điều kiện mới cho phép hiển thị lại nút bấm khi gặp lỗi từ phía cổng giao vận.
- Tự động gọi tải lại dữ liệu (`resource.reload()` và `timeline.reload()`) ngay trong khối xử lý lỗi của thao tác chấp nhận đơn. Nếu backend đã tạo vận đơn thành công trước đó nhưng trả về mã báo trùng, giao diện sẽ tải lại và hiển thị mã vận đơn mới nhất thay vì giữ trạng thái lỗi.
- Cập nhật nội dung thông báo cho mã lỗi `SHIPMENT_ALREADY_EXISTS` trong `src/lib/errors/error-messages.ts`, giải thích rõ đơn hàng đã có mã vận đơn và hệ thống đang đồng bộ lại.

Phụ thuộc backend:
- Endpoint `POST /api/v1/orders/{orderId}/accept` và `POST /api/v1/sub-orders/{subOrderId}/shipments/retry` của CommerceService và FulfillmentService.

### Commit 72569cb: feat(admin): add dual-mode ghn status control and live carrier inspection

Commit này mở rộng tính năng quản lý vận đơn và kiểm thử trạng thái giao vận tại trang `/admin/shipments`.

- Bổ sung các phương thức gọi API mới trong `src/features/fulfillment/services/fulfillment.service.ts`:
  - `getCarrierLiveStatus`: gọi endpoint `GET /api/v1/shipments/{trackingNumber}/carrier-status` để lấy dữ liệu thực tế từ máy chủ GHN.
  - `switchCarrierStatus`: gọi endpoint `POST /api/v1/shipments/{trackingNumber}/switch-carrier-status` để đổi trạng thái trực tiếp trên cổng GHN.
  - `syncShipmentStatusByTracking`: gọi endpoint `POST /api/v1/shipments/tracking/{trackingNumber}/sync-status` để đồng bộ trạng thái từ GHN về hệ thống và đơn hàng con.
- Mở rộng các kiểu dữ liệu trong `src/features/fulfillment/types/index.ts` và export tại `src/features/fulfillment/index.ts`, gồm `CarrierLiveStatus`, `ShipmentStatusOverview`, `SwitchCarrierStatusParams`, `SwitchCarrierStatusResult` và `GhnSyncAttemptResult`.
- Thiết kế lại màn hình `src/features/admin/AdminShipmentsScreen.tsx`:
  - Bổ sung bảng đối soát trạng thái hai bên (Dual-State Card). Cột bên trái hiển thị trạng thái Vận đơn và Đơn hàng con trong hệ thống. Cột bên phải hiển thị trạng thái thực tế đọc trực tiếp từ cổng GHN, kèm thời gian cập nhật của từng bên.
  - Bổ sung thanh chỉ báo đồng bộ: gắn nhãn xanh khi hai bên khớp nhau và gắn nhãn vàng kèm cảnh báo khi phát hiện lệch trạng thái.
  - Thêm hai nút thao tác nhanh: làm mới dữ liệu từ GHN và đồng bộ từ GHN vào hệ thống.
  - Chia bộ điều khiển thành hai chế độ cập nhật độc lập:
    - Chế độ 1 (Cập nhật hệ thống): Admin đổi trạng thái vận đơn và đơn con trong hệ thống ngay lập tức, gửi lệnh cập nhật kèm theo sang GHN nếu được hỗ trợ. Nếu GHN từ chối hoặc không có endpoint tương ứng, hệ thống vẫn cập nhật thành công mà không bị chặn.
    - Chế độ 2 (Đổi trạng thái qua cổng GHN): Gửi trực tiếp các lệnh hủy đơn, yêu cầu chuyển hoàn hoặc giao lại sang cổng GHN. Chỉ khi GHN phản hồi thành công thì hệ thống mới cập nhật trạng thái theo. Nếu GHN từ chối, hệ thống giữ nguyên và hiển thị lỗi từ GHN.
- Bổ sung định dạng CSS cho thẻ đối soát và bộ chuyển đổi chế độ trong `src/features/admin/AdminShipmentsScreen.css`.

Phụ thuộc backend:
- FulfillmentService cung cấp các endpoint mới:
  - `GET /api/v1/shipments/{trackingNumber}/carrier-status`
  - `POST /api/v1/shipments/{trackingNumber}/switch-carrier-status`
  - `POST /api/v1/shipments/tracking/{trackingNumber}/sync-status`
  - Cập nhật `POST /api/v1/shipments/{trackingNumber}/simulate-shipper-status` trả về chi tiết kết quả đồng bộ GHN.

## 3. Files implemented

Danh sách các tệp thay đổi trên nhánh fixproduct:

- `src/features/admin/AdminShipmentsScreen.css`: Thêm kiểu dáng cho thẻ đối soát hai bên và bộ chọn chế độ cập nhật.
- `src/features/admin/AdminShipmentsScreen.tsx`: Triển khai giao diện đối soát trạng thái, tích hợp hai chế độ cập nhật và xử lý dữ liệu GHN trực tiếp.
- `src/features/auction/AuctionOrderSellerActions.tsx`: Mở khóa nút thử lại vận đơn đấu giá khi gặp lỗi và tự động tải lại dòng thời gian sau khi chấp nhận đơn.
- `src/features/commerce/BuyerCommerceScreens.tsx`: Thay thế hủy đơn hàng mẹ bằng hủy đơn con theo shop, tích hợp hộp thoại xác nhận hủy chi tiết.
- `src/features/commerce/SubOrderDetailScreen.tsx`: Thêm hộp thoại xác nhận hủy đơn con và xử lý thông báo tiền hoàn qua ví.
- `src/features/commerce/order-rules.ts`: Bổ sung hàm kiểm tra điều kiện hủy đơn con của người mua.
- `src/features/fulfillment/index.ts`: Xuất các kiểu dữ liệu mới phục vụ đối soát và chuyển đổi trạng thái vận chuyển.
- `src/features/fulfillment/services/fulfillment.service.ts`: Khai báo các hàm gọi API đối soát, chuyển trạng thái GHN và đồng bộ vận đơn.
- `src/features/fulfillment/types/index.ts`: Bổ sung các kiểu dữ liệu cho trạng thái GHN trực tiếp, kết quả đổi trạng thái và phản hồi tổng quan.
- `src/features/seller/SellerScreens.tsx`: Thêm cờ chặn bấm đúp khi duyệt đơn và cho phép mở lại nút tạo lại vận đơn khi có lỗi.
- `src/lib/errors/error-messages.ts`: Bổ sung và chuẩn hóa thông điệp lỗi hủy đơn và vận đơn đã tồn tại.
- `tests/order-rules.test.mjs`: Bổ sung kịch bản kiểm thử tự động cho quy tắc hủy đơn con.

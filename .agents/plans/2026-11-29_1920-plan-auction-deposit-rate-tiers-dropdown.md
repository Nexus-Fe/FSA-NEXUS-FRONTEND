# Kế hoạch Hiển thị Tag Dropdown 4 Mức Tỷ lệ Cọc Đấu giá (Nexus-Fe)

> **Vị trí lưu trữ:** `.agents/plans/2026-11-29_1920-plan-auction-deposit-rate-tiers-dropdown.md`
> **Trạng thái:** Hoàn thành (Đã kiểm chứng `typecheck`, `lint`, `build`, `gitnexus detect-changes`)

- ⏱️ **Thời gian lập:** Chủ Nhật, 29/11/2026, 19:20 (UTC+7)
- ⏱️ **Thời gian cập nhật:** Chủ Nhật, 29/11/2026, 19:24 (UTC+7)

---

## 1. Mục tiêu (Objective)
Cải thiện hiển thị **Tỷ lệ cọc** trong `AuctionDepositPanel.tsx`:
1. Hiển thị phần trăm tỷ lệ cọc (`requirement.ratePercent%`) dưới dạng **tag có nút dropdown** (`chevronDown`).
2. Khi bấm vào tag sẽ mở bảng 4 mức tỷ lệ cọc theo điểm uy tín (theo đặc tả `01_AUCTION_END_TO_END_FLOW.md`):
   - Uy tín Rất Tốt (`80–100 điểm`): **5%**
   - Uy tín Khá (`60–79 điểm`): **10%**
   - Uy tín Trung bình (`40–59 điểm`): **15%**
   - Uy tín Thấp / Khách mới (`0–39 điểm` hoặc chưa có lịch sử): **20%**
3. Tự động **sáng xanh** mức mà người dùng hiện tại đang đứng dựa trên `requirement.buyerStanding` (`reputationScore`, `isNewUser`, `violationStreak`), đồng thời giải thích ngắn gọn lý do (điểm uy tín hiện tại, phụ thu `+10%` nếu chuỗi bỏ kèo $\ge 2$, hoặc áp dụng mức cọc tối thiểu nếu có).

---

## 2. Context & Files cần đọc
- `src/features/auction/AuctionDepositPanel.tsx`
- `src/features/auction/types/index.ts`
- `src/styles/globals.css`

---

## 3. Phân tích rủi ro & Phạm vi ảnh hưởng (Impact Analysis)
- Kết quả GitNexus `impact`: `AuctionDepositPanel` có `risk: LOW` (chỉ dùng tại `AuctionRoomScreen`).
- Dữ liệu `buyerStanding` và `ratePercent` đã có sẵn từ API `GET /api/v1/auctions/{auctionId}/deposit-requirement`, không cần gọi thêm API hay thay đổi BE.

---

## 4. Checklist các bước thực hiện (Step-by-Step Implementation)
- [x] **Bước 1:** Cập nhật `src/features/auction/AuctionDepositPanel.tsx`:
  - Thêm định nghĩa 4 mức tỷ lệ cọc và hàm `resolveActiveDepositTierKey(buyerStanding)`.
  - Biến mục tỷ lệ cọc thành tag button có icon `chevronDown` + dropdown panel đóng/mở khi click, hỗ trợ click ngoài và phím `Escape`.
  - Tô sáng xanh mức đang active và hiển thị giải thích điểm uy tín / phụ thu / cọc tối thiểu.
- [x] **Bước 2:** Cập nhật `src/styles/globals.css`: thêm style cho `.auction-deposit-rate-wrap`, `.auction-deposit-rate-tag`, `.auction-deposit-tiers-popover`, `.auction-deposit-tier-row`, `.auction-deposit-tier-row.is-active` (sáng xanh rõ ràng).
- [x] **Bước 3:** Kiểm chứng bằng `npm run typecheck`, `npm run lint`, `npm run build` và `gitnexus detect-changes`.

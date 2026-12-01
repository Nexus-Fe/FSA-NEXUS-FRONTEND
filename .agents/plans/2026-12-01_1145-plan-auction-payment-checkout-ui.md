# Plan: Fix & Align Auction Payment and Checkout UI with System Design

**Created:** 2026-12-01 11:45 (UTC+7)
**Last Updated:** 2026-12-01 11:45 (UTC+7)
**Target Repository:** `Nexus-Fe` (`/home/yuikiri/Documents/Code/Yuikiri/Github/Nexus-Fe`)

---

## 1. Objective
Audit and fix the Buyer Auction Payment & Checkout experience (`/buyer/auctions/[id]/payment` and Stripe return redirect `/buyer/payment/result`) so it matches Nexus System Design (`03_AUCTION_ORDER_FLOW.md`, `COMMERCE_HANDOFF_BUY_NOW_AND_RESERVE.md`, `checkout-reference-style-plan-2026-11-15.md`) and regular `CheckoutScreen` patterns, fixing layout duplication, missing address edit/display, missing GHN chain verification, unclear `BUY_NOW` / pre-shipping money breakdown, payment method selection UX, and dropped Stripe return/cancel state.

## 2. Context & Files Read
- System Design & Backend Contracts (`Nexus-Be`):
  - `src/Services/Commerce/docs/fe/flows/03_AUCTION_ORDER_FLOW.md`
  - `src/Services/Commerce/docs/api/AuctionOrders/PUT_AUCTION_ORDERS_SHIPPING.md`
  - `src/Services/Commerce/docs/api/AuctionOrders/POST_AUCTION_ORDERS_PAY.md`
  - `src/Services/Auction/docs/COMMERCE_HANDOFF_BUY_NOW_AND_RESERVE.md`
  - `src/Services/Commerce/Commerce.Application/Services/AuctionOrder/AuctionOrderService.cs`
  - `src/Services/Commerce/Commerce.Application/Services/AuctionOrder/AuctionOrderResponses.cs`
  - `src/Services/Commerce/Commerce.Api/Controllers/Public/AuctionOrdersController.cs`
- Frontend (`Nexus-Fe`):
  - `design-plans/checkout-reference-style-plan-2026-11-15.md`
  - `src/features/auction/AuctionOrderPayment.tsx` & `AuctionOrderPayment.css`
  - `src/features/auction/AuctionPages.tsx` (`BuyerAuctionResultScreen`)
  - `src/features/auction/services/auction-order.service.ts`
  - `src/features/commerce/BuyerCommerceScreens.tsx` (`CheckoutScreen`)
  - `src/app/(marketplace)/buyer/payment/result/page.tsx`
  - `src/features/shipping/GhnLocationSelect.tsx` & `ghn-address.ts`

## 3. Impact Analysis
- `src/app/(marketplace)/buyer/payment/result/page.tsx`: Preserve `checkout` query parameter when redirecting auction orders back to `/buyer/auctions/[id]/payment`. Low risk, isolated to auction Stripe return redirect.
- `src/features/auction/services/auction-order.service.ts`: Add optional `remainingAmount?: number` to `AuctionOrderDetail` type (already returned by backend DTO). Zero breaking impact.
- `src/features/auction/AuctionOrderPayment.tsx` & `AuctionOrderPayment.css`: Refactor into a proper 2-column `.checkout-layout` checkout experience for `PendingPayment` (with saved address review + `"Sửa địa chỉ"`, `GhnLocationSelect` `onCheck`/`ghnWriteBlock`, inline field errors, radio-card payment selection for `Ví Nexus` / `Stripe`, `BUY_NOW` vs `WINNER` money breakdown, sticky `.checkout-summary`, primary CTA, and cancel-purchase option) and clean post-payment/tracking view. Also extract pure helper functions (address parsing & payment breakdown formatting) so they can be unit tested in `tests/auction-modules.test.mjs`.
- `src/features/auction/AuctionPages.tsx`: Update `BuyerAuctionResultScreen` when `payment === true` so it renders the unified checkout/order payment flow without duplicating `BuyerAuctionOutcomePanel`, financial facts, or `OrderProgressStepper` / `ShipmentTimelineList`.

## 4. Step-by-Step Implementation Checklist
- [x] Update `src/features/auction/services/auction-order.service.ts` to include `remainingAmount?: number` on `AuctionOrderDetail`.
- [x] Update `src/app/(marketplace)/buyer/payment/result/page.tsx` to preserve `checkout` query param when redirecting to `ROUTES.buyer.auctionPayment(auctionId)`.
- [x] Create pure helper module `src/features/auction/auction-payment-view.ts` for parsing saved `shippingAddress` JSON, validating shipping inputs (`validateAuctionShipping`), and computing display labels/amounts (`WINNER` vs `SECOND_CHANCE` vs `BUY_NOW`, pre-shipping vs post-shipping).
- [x] Update `src/features/auction/AuctionOrderPayment.tsx` and `AuctionOrderPayment.css` to implement the 2-column checkout layout, address review & edit flow, GHN chain verification (`onCheck`/`ghnWriteBlock`), radio-card payment methods (`Wallet` / `Stripe`), Stripe return/cancel banners, cancel-right option, and single post-payment tracking stepper.
- [x] Update `BuyerAuctionResultScreen` in `src/features/auction/AuctionPages.tsx` when `payment === true` to avoid duplicate cards and duplicate `OrderProgressStepper` / `ShipmentTimelineList`.
- [x] Add unit tests in `tests/auction-modules.test.mjs` covering `auction-payment-view.ts` (saved address parsing, `BUY_NOW` vs `WINNER` breakdown, pre-shipping total, validation).

## 5. Verification Plan
- `npm run typecheck`
- `npm run lint` (targeted files and/or full lint)
- `node --test --experimental-loader ./tests/alias-loader.mjs tests/auction-modules.test.mjs` (and full `npm test` / `node --test` suite)
- `npm run build`

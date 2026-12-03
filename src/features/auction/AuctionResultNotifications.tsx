"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Modal } from "@/components/ui/Modal";
import { ButtonLink } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { notificationService, notifyNotificationsChanged } from "@/features/notification";
import { getStoredAccessToken } from "@/lib/api/client";
import { useApiResource } from "@/lib/api/use-api-resource";
import { AuctionHubClient } from "@/lib/realtime/hub-client";
import { formatMoney } from "@/lib/presentation";
import { describeOutcome } from "./auction-outcome";
import { auctionResultNotification, auctionResultNotificationKey, pendingAuctionOfferNotice, type AuctionResultNotification } from "./auction-result-notification";
import { BuyerAuctionOutcomePanel } from "./BuyerAuctionOutcomePanel";
import { auctionService } from "./services/auction.service";
import "./buyer-auction-outcome.css";

const shown = new Set<string>();

function wasShown(key: string) {
  try { return shown.has(key) || window.localStorage.getItem(key) === "dismissed"; }
  catch { return shown.has(key); }
}

export function AuctionResultNotifications() {
  const { user } = useSession();
  return user?.id ? <Inbox key={user.id} userId={user.id} /> : null;
}

function Inbox({ userId }: { userId: string }) {
  const [notice, setNotice] = useState<AuctionResultNotification | null>(null);
  const [now, setNow] = useState(0);
  const active = useRef<AuctionResultNotification | null>(null);
  const refresh = useRef<() => void>(() => {});
  const refreshOutcome = useRef<() => void>(() => {});
  const result = useApiResource(notice?.outcome === "runner-up" ? `auction-notice:${userId}:${notice.auctionId}:${notice.offerId ?? "ended"}` : null,
    (signal) => auctionService.result(notice!.auctionId, signal).then((response) => response.data));

  const reloadOutcome = result.reload;
  useEffect(() => {
    refreshOutcome.current = notice?.outcome === "runner-up" ? reloadOutcome : () => {};
  }, [notice, reloadOutcome]);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    let reloadRequested = false;
    let hub: AuctionHubClient | null = null;

    function show(candidate: AuctionResultNotification) {
      if (active.current && (!candidate.offerId || active.current.offerId)) return false;
      const key = auctionResultNotificationKey(userId, candidate.auctionId, candidate.offerId);
      if (wasShown(key) || controller.signal.aborted) return false;

      shown.add(key);
      try { window.localStorage.setItem(key, "dismissed"); } catch { /* The in-memory set covers this session. */ }
      active.current = candidate;
      setNotice(candidate);
      if (candidate.item) {
        void notificationService.markAsRead(candidate.item.id).then(() => notifyNotificationsChanged()).catch(() => {});
      }
      if (candidate.offerId) notifyNotificationsChanged();
      return true;
    }

    async function load() {
      if (active.current?.offerId || controller.signal.aborted || document.visibilityState !== "visible") return;
      if (loading) {
        reloadRequested = true;
        return;
      }
      loading = true;
      try {
        let page = 1;
        let hasNextPage = true;
        while (hasNextPage && !controller.signal.aborted) {
          const inbox = await notificationService.getNotifications(page, 50, false, controller.signal);
          const candidates = inbox.items.map((item) => auctionResultNotification(item));
          if (candidates.some((candidate) => candidate?.offerId && show(candidate))) return;
          if (candidates.some((candidate) => candidate && show(candidate))) return;
          hasNextPage = inbox.pagination.hasNextPage;
          page += 1;
        }
      } catch {
        // The next reconnect or visible-tab refresh retries the inbox.
      } finally {
        loading = false;
        if (reloadRequested) {
          reloadRequested = false;
          void load();
        }
      }
    }

    let checkingOffers = false;
    async function checkOffers() {
      if (checkingOffers || active.current?.offerId || controller.signal.aborted || document.visibilityState !== "visible") return;
      checkingOffers = true;
      try {
        let page = 1;
        let hasNextPage = true;
        while (hasNextPage && !controller.signal.aborted) {
          const { data } = await auctionService.myOffers(page, controller.signal, 20, "Pending");
          if (data.items.some((offer) => {
            const candidate = pendingAuctionOfferNotice(offer);
            return candidate && show(candidate);
          })) return;
          hasNextPage = data.pagination.hasNextPage;
          page += 1;
        }
      } catch {
        // The notification hub and inbox remain available if this request fails.
      } finally {
        checkingOffers = false;
      }
    }

    const checkInbox = () => { void load(); };
    const checkPendingOffers = () => { void checkOffers(); };
    const refreshVisible = () => { checkInbox(); checkPendingOffers(); };
    refresh.current = refreshVisible;
    refreshVisible();
    void fetch("/api/realtime", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((config: { url?: string } | null) => {
        if (controller.signal.aborted || !config?.url) return;
        hub = new AuctionHubClient(config.url, undefined, undefined,
          { path: "/hubs/notifications", accessToken: getStoredAccessToken });
        hub.on("NotificationCreated", () => {
          notifyNotificationsChanged();
          refreshOutcome.current();
          refreshVisible();
        });
        hub.onStatus((status) => { if (status === "connected") refreshVisible(); });
        void hub.start();
      }).catch(() => {});
    window.addEventListener("focus", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    const timer = window.setInterval(checkInbox, 30_000);
    const offerTimer = window.setInterval(checkPendingOffers, 5_000);
    return () => {
      controller.abort();
      hub?.stop();
      window.clearInterval(timer);
      window.clearInterval(offerTimer);
      window.removeEventListener("focus", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [userId]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [notice]);

  if (!notice) return null;
  const destination = notice.outcome === "winner" && !notice.waitingForApproval
    ? ROUTES.buyer.auctionPayment(notice.auctionId)
    : ROUTES.buyer.auctionResult(notice.auctionId);
  const title = notice.offerId ? "Bạn được mời nhận đơn đấu giá"
    : notice.outcome === "winner"
    ? notice.waitingForApproval ? "Bạn đặt giá cao nhất" : "Bạn đã thắng phiên đấu giá"
    : notice.outcome === "runner-up" ? "Bạn về nhì trong phiên đấu giá" : "Bạn không thắng phiên đấu giá";
  function close() {
    active.current = null;
    setNotice(null);
    refresh.current();
  }

  const runnerOutcome = result.data ? describeOutcome(result.data, userId) : null;
  const invitation = notice.offerId && notice.offerId === result.data?.secondChance?.offerId ? result.data : null;
  const showOfferActions = Boolean(invitation && runnerOutcome?.hasOffer);
  const waitingMessage = runnerOutcome && !runnerOutcome.hasOffer && !runnerOutcome.won
    ? runnerOutcome.nextStep
    : "Cọc của bạn được giữ để bảo lưu cơ hội mua. Nếu người thắng không thanh toán và phiên được chuyển lượt, bạn sẽ nhận lời mời riêng để quyết định.";
  return <Modal open title={title} onClose={close} panelClassName="auction-result-dialog"
    footer={<>{!showOfferActions && <ButtonLink href={destination} onClick={close}>{notice.outcome === "winner" && !notice.waitingForApproval ? "Đi tới thanh toán" : "Xem kết quả"}</ButtonLink>}
      <button type="button" className="button button-secondary" onClick={close}>Đóng</button></>}>
    <div className="auction-result-notice" data-outcome={notice.outcome}>
      {invitation && runnerOutcome
        ? <BuyerAuctionOutcomePanel result={invitation} outcome={runnerOutcome} now={now} reload={result.reload} onAccepted={close} showHeading={false} />
        : <p>{notice.outcome === "runner-up" && !notice.offerId ? waitingMessage : notice.item?.body || (notice.offerPrice != null ? `Giá bạn đã đặt: ${formatMoney(notice.offerPrice)}` : title)}</p>}
      {notice.outcome === "winner" && !notice.waitingForApproval && <p>Bạn có 24 giờ để nhập thông tin nhận hàng và thanh toán. Số tiền phải trả đã trừ cọc của bạn.</p>}
    </div>
  </Modal>;
}

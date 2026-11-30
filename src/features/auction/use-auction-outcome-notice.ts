"use client";

import { useEffect, useState } from "react";

export function auctionOutcomeNoticeKey(auctionId: string, userId: string, offerId?: string | null) {
  return `nexus:auction-outcome:${auctionId.toLowerCase()}:${userId.toLowerCase()}:${offerId ?? "ended"}`;
}

export function useAuctionOutcomeNotice(key: string) {
  const [visibleKey, setVisibleKey] = useState("");
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => {
      let dismissed = false;
      try {
        dismissed = window.localStorage.getItem(key) === "dismissed";
      } catch {
        // The popup remains available when browser storage is disabled.
      }
      setVisibleKey(dismissed ? "" : key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key]);

  function dismiss() {
    if (!key) return;
    try {
      window.localStorage.setItem(key, "dismissed");
    } catch {
      // Still close this instance when browser storage is disabled.
    }
    setVisibleKey("");
  }

  return { open: Boolean(key && visibleKey === key), dismiss, closePreview: () => setVisibleKey("") };
}

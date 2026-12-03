"use client";

import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";

const TRACKED_METRICS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

export function WebVitalsReporter() {
  const pathname = usePathname();

  useReportWebVitals((metric) => {
    if (!TRACKED_METRICS.has(metric.name)) return;
    try {
      const payload = JSON.stringify({
        id: metric.id,
        name: metric.name,
        value: Number(metric.value.toFixed(4)),
        rating: metric.rating,
        navigationType: metric.navigationType,
        path: pathname,
      });

      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/vitals", blob);
        return;
      }

      void fetch("/api/vitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Telemetry must never interrupt user interactions.
    }
  });

  return null;
}

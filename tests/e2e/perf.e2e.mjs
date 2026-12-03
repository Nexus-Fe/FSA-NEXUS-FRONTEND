// Performance budget check under Slow 4G + 4x CPU throttling on a mid-tier mobile viewport (390x844).
// Usage: E2E_BASE_URL=http://localhost:3000 npm run test:perf
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseUrl = process.env.E2E_BASE_URL || 'http://localhost:3000';
const channel = process.env.E2E_CHROME_CHANNEL || 'chrome';

const BUDGET = {
  lcpMs: 2500,
  cls: 0.1,
  interactionMs: 100,
};

async function measureRoute(browser, path) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1600 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.addInitScript(() => {
    window.__perfMetrics = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) window.__perfMetrics.lcp = last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__perfMetrics.cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      // Unsupported PerformanceObserver entry type in older browsers.
    }
  });

  await page.goto(`${baseUrl}${path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('main', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);

  const metrics = await page.evaluate(() => window.__perfMetrics);

  const interactionMs = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const start = performance.now();
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        requestAnimationFrame(() => resolve(performance.now() - start));
      }),
  );

  await context.close();

  return {
    path,
    lcpMs: Math.round(metrics.lcp),
    cls: Number(metrics.cls.toFixed(4)),
    interactionMs: Math.round(interactionMs),
  };
}

try {
  const probe = await fetch(baseUrl, { signal: AbortSignal.timeout(5000) });
  if (!probe.ok && probe.status >= 500) {
    console.warn(`[perf] Warning: ${baseUrl} responded with HTTP ${probe.status}`);
  }
} catch {
  console.error(`[perf] Cannot reach ${baseUrl}. Start the production server first: npm run build && npm run start`);
  process.exit(2);
}

const browser = await chromium.launch({ channel, headless: true });
try {
  for (const path of ['/', '/catalog']) {
    const result = await measureRoute(browser, path);
    console.log(`[perf] ${result.path}: LCP=${result.lcpMs}ms, CLS=${result.cls}, interaction=${result.interactionMs}ms`);
    assert.ok(result.lcpMs <= BUDGET.lcpMs, `${result.path} LCP ${result.lcpMs}ms exceeded budget ${BUDGET.lcpMs}ms`);
    assert.ok(result.cls <= BUDGET.cls, `${result.path} CLS ${result.cls} exceeded budget ${BUDGET.cls}`);
    assert.ok(
      result.interactionMs <= BUDGET.interactionMs,
      `${result.path} interaction ${result.interactionMs}ms exceeded budget ${BUDGET.interactionMs}ms`,
    );
  }
} finally {
  await browser.close();
}

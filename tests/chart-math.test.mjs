import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDonutSlices,
  buildPlatformRevenueStructure,
  buildSellerRevenuePeriods,
  buildSellerStructureParts,
  computeNiceScale,
  computeStarDistribution,
  formatCompactVnd,
} from "../src/components/ui/chart-math.ts";

const DAY = 86_400_000;
const now = Date.parse("2026-12-01T05:00:00Z");
const row = (daysAgo, gross, fee = 0, shop = 0, product = 0) => ({
  completedAt: new Date(now - daysAgo * DAY).toISOString(),
  gross, fee, shopDiscount: shop, productDiscount: product, net: gross - fee - shop - product,
});
const sum = (periods, key) => periods.reduce((s, p) => s + p.amounts[key], 0);

test("nice scale always contains zero and covers the data", () => {
  for (const [lo, hi] of [[0, 0], [0, 950_000], [-300_000, 0], [-120_000, 2_400_000]]) {
    const s = computeNiceScale(lo, hi);
    assert.ok(s.ticks.includes(0));
    assert.ok(s.min <= lo && s.max >= hi);
  }
});

test("compact money uses a real minus and units", () => {
  assert.equal(formatCompactVnd(0), "0 ₫");
  assert.equal(formatCompactVnd(500), "500 ₫");
  assert.equal(formatCompactVnd(-2_500_000), "−2,5 tr");
});

test("7 day preset gives 7 unique day labels and keeps every row", () => {
  const rows = [row(0, 1000, 50), row(1, 2000, 100), row(6, 500)];
  const p = buildSellerRevenuePeriods(rows, "7", now);
  assert.equal(p.length, 7);
  assert.equal(new Set(p.map((x) => x.label)).size, 7);
  assert.equal(sum(p, "gross"), 3500);
  assert.equal(sum(p, "fee"), -150);
});

test("30 and 90 presets bucket 10 and 13 windows and conserve totals", () => {
  const rows = [row(0, 100), row(15, 200), row(29, 300), row(80, 400)];
  assert.equal(buildSellerRevenuePeriods(rows, "30", now).length, 10);
  assert.equal(sum(buildSellerRevenuePeriods(rows, "30", now), "gross"), 600);
  assert.equal(buildSellerRevenuePeriods(rows, "90", now).length, 13);
  assert.equal(sum(buildSellerRevenuePeriods(rows, "90", now), "gross"), 1000);
});

test("all preset is empty without orders, attaches year groups, and conserves totals", () => {
  assert.deepEqual(buildSellerRevenuePeriods([], "all", now), []);
  const rows = [row(0, 100), row(400, 200), row(900, 300)];
  const p = buildSellerRevenuePeriods(rows, "all", now);
  assert.ok(p.length > 1);
  assert.equal(sum(p, "gross"), 600);
  assert.ok(new Set(p.map((x) => x.group).filter(Boolean)).size > 1);
});

test("seller donut parts partition gross without double counting", () => {
  const p = buildSellerRevenuePeriods([row(1, 1_000_000, 50_000, 30_000, 20_000)], "7", now);
  const { grossTotal, parts } = buildSellerStructureParts(p);
  assert.equal(grossTotal, 1_000_000);
  assert.equal(parts.reduce((s, x) => s + x.amount, 0), grossTotal);
  assert.equal(parts.find((x) => x.key === "net").amount, 900_000);
});

test("platform structure handles profit and loss without abs tricks", () => {
  const profit = buildPlatformRevenueStructure(100, 40);
  assert.equal(profit.isLoss, false);
  assert.equal(profit.parts.reduce((s, x) => s + x.amount, 0), 100);
  const loss = buildPlatformRevenueStructure(100, 250);
  assert.equal(loss.isLoss, true);
  assert.equal(loss.parts.reduce((s, x) => s + x.amount, 0), 250);
  assert.equal(buildPlatformRevenueStructure(0, 0).centerTotal, 0);
});

test("donut ignores negative parts and fractions sum to 1", () => {
  const items = [
    { key: "a", label: "A", color: "#000", amount: 30 },
    { key: "b", label: "B", color: "#111", amount: 70 },
    { key: "c", label: "C", color: "#222", amount: -50 },
  ];
  const r = buildDonutSlices(items, new Set());
  assert.equal(r.totalVisible, 100);
  assert.ok(Math.abs(r.slices.reduce((s, x) => s + x.fraction, 0) - 1) < 1e-9);
  const hidden = buildDonutSlices(items, new Set(["a"]));
  assert.equal(hidden.totalVisible, 70);
});

test("star bars use the share of total so label and bar agree", () => {
  const { total, bars } = computeStarDistribution({ star5: 1, star4: 1, star3: 1, star2: 0, star1: 0 }, []);
  assert.equal(total, 3);
  assert.equal(bars[0].percent, 33);
  assert.ok(Math.abs(bars[0].fillRatio - 1 / 3) < 1e-9);
  const fallback = computeStarDistribution(null, [{ rating: 5 }, { rating: 5 }, { rating: 1 }]);
  assert.equal(fallback.bars[0].count, 2);
  assert.equal(computeStarDistribution(null, []).bars[0].fillRatio, 0);
});

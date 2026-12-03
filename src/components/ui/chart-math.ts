export type ChartMeasure<K extends string> = {
  key: K;
  label: string;
  color: string;
  /** Optional role: "line" draws a trend line & markers instead of stacked bars. */
  kind?: "bar" | "line";
};

export type ChartPeriod<K extends string> = {
  /** Short label shown on the X-axis (e.g. "01/12", "12/2026"). */
  label: string;
  /** Optional fuller range description shown in tooltips/details (e.g. "29/11 – 01/12/2026"). */
  detailLabel?: string;
  /** Optional bucket the period belongs to (e.g. "Năm 2026"), used for the "whole year" subtotal. */
  group?: string;
  amounts: Record<K, number>;
};

export type NiceScale = {
  min: number;
  max: number;
  step: number;
  ticks: number[];
};

const NICE_MULTIPLIERS = [1, 2, 2.5, 5, 10] as const;
const VN_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Computes human-friendly Y-axis ticks that always include an exact `0` baseline.
 * Handles all-zero, positive-only, negative-only, and diverging (+/-) series cleanly.
 */
export function computeNiceScale(minValue: number, maxValue: number, targetSteps = 4): NiceScale {
  const safeMin = Number.isFinite(minValue) ? Math.min(0, minValue) : 0;
  const safeMax = Number.isFinite(maxValue) ? Math.max(0, maxValue) : 0;

  if (safeMin === 0 && safeMax === 0) {
    return { min: 0, max: 1_000_000, step: 500_000, ticks: [0, 500_000, 1_000_000] };
  }

  const rawRange = safeMax - safeMin;
  const roughStep = rawRange / Math.max(2, targetSteps);
  const exponent = Math.floor(Math.log10(roughStep));
  const magnitude = 10 ** exponent;
  const fraction = roughStep / magnitude;
  const niceFraction = NICE_MULTIPLIERS.find((m) => m >= fraction - 1e-9) ?? 10;
  const step = niceFraction * magnitude;

  const min = safeMin < 0 ? Math.floor(safeMin / step) * step : 0;
  const max = safeMax > 0 ? Math.ceil(safeMax / step) * step : 0;

  const ticks: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i++) {
    const value = min + i * step;
    ticks.push(Math.abs(value) < 1e-6 ? 0 : Math.round(value));
  }
  if (!ticks.includes(0)) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }

  return { min: ticks[0], max: ticks[ticks.length - 1], step, ticks };
}

const compactNumber = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

/**
 * Formats Vietnamese Dong concisely for chart axes & compact badges (`0 ₫`, `500 N`, `1,2 tr`, `3,5 tỷ`).
 * Uses the typographic minus `−` (`\u2212`) for negative values.
 */
export function formatCompactVnd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0 ₫";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}${compactNumber.format(abs / 1_000_000_000)} tỷ`;
  if (abs >= 1_000_000) return `${sign}${compactNumber.format(abs / 1_000_000)} tr`;
  if (abs >= 1_000) return `${sign}${compactNumber.format(abs / 1_000)} N`;
  return `${sign}${Math.round(abs)} ₫`;
}

export type DonutPart<K extends string> = {
  key: K;
  label: string;
  color: string;
  /** Non-negative amount representing an independent, mutually exclusive share of the whole. */
  amount: number;
};

export type DonutSliceGeometry<K extends string> = DonutPart<K> & {
  fraction: number;
  length: number;
  dashOffset: number;
  midAngle: number;
  shown: boolean;
};

/**
 * Computes non-overlapping donut ring arc segments from mutually exclusive non-negative parts.
 * Never uses `Math.abs` on negative numbers, preventing losses/deductions from masquerading as positive shares.
 */
export function buildDonutSlices<K extends string>(
  items: readonly DonutPart<K>[],
  hidden: ReadonlySet<K>,
  radius = 80,
  gap = 3,
): {
  slices: DonutSliceGeometry<K>[];
  visible: DonutPart<K>[];
  totalVisible: number;
  totalAll: number;
} {
  const sanitized = items.map((item) => ({
    ...item,
    amount: Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0,
  }));
  const totalAll = sanitized.reduce((sum, item) => sum + item.amount, 0);
  const visible = sanitized.filter((item) => !hidden.has(item.key) && item.amount > 0);
  const totalVisible = visible.reduce((sum, item) => sum + item.amount, 0);
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const slices: DonutSliceGeometry<K>[] = [];
  for (const item of sanitized) {
    const shown = !hidden.has(item.key) && item.amount > 0;
    const fraction = shown && totalVisible > 0 ? item.amount / totalVisible : 0;
    const rawLength = fraction * circumference;
    const sliceGap = visible.length > 1 ? Math.min(gap, rawLength / 4) : 0;
    const midAngle = (offset + rawLength / 2) / radius;
    const dashOffset = -offset - sliceGap / 2;
    offset += rawLength;
    slices.push({
      ...item,
      shown,
      fraction,
      length: Math.max(0, rawLength - sliceGap),
      dashOffset,
      midAngle,
    });
  }

  return { slices, visible, totalVisible, totalAll };
}

export type SellerBucketInput = {
  completedAt: string;
  gross: number;
  productDiscount: number;
  shopDiscount: number;
  fee: number;
  net: number;
};

export type SellerChartKey = "gross" | "productDiscount" | "shopDiscount" | "fee" | "net";
export type SellerPeriodPreset = "7" | "30" | "90" | "all";

function vnDayIndex(ms: number): number {
  return Math.floor((ms + VN_OFFSET_MS) / DAY_MS);
}

function formatDayMonthVn(dayIndex: number): string {
  const date = new Date(dayIndex * DAY_MS);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function formatFullDateVn(dayIndex: number): string {
  const date = new Date(dayIndex * DAY_MS);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function formatYearGroupVn(dayIndex: number): string {
  return `Năm ${new Date(dayIndex * DAY_MS).getUTCFullYear()}`;
}

function emptySellerAmounts(): Record<SellerChartKey, number> {
  return { gross: 0, productDiscount: 0, shopDiscount: 0, fee: 0, net: 0 };
}

function accumulateSellerRow(target: Record<SellerChartKey, number>, row: SellerBucketInput): void {
  target.gross += Number.isFinite(row.gross) ? row.gross : 0;
  target.productDiscount -= Number.isFinite(row.productDiscount) ? row.productDiscount : 0;
  target.shopDiscount -= Number.isFinite(row.shopDiscount) ? row.shopDiscount : 0;
  target.fee -= Number.isFinite(row.fee) ? row.fee : 0;
  target.net += Number.isFinite(row.net) ? row.net : 0;
}

/**
 * Buckets completed seller orders into natural Vietnam-timezone (`UTC+7`) calendar periods:
 * - `"7"`: 7 individual calendar days (`dd/MM`), never duplicating day labels.
 * - `"30"`: 10 three-day windows (`dd/MM` on axis, `dd/MM – dd/MM` in tooltip).
 * - `"90"`: 13 weekly windows (`dd/MM` on axis, `dd/MM – dd/MM` in tooltip).
 * - `"all"`: empty `[]` when there are no orders; otherwise adaptive day / week / month / quarter buckets.
 *
 * Uses the exact same `[start, now]` timestamp filter as `SellerRevenueReport` so KPI totals and chart totals match 100%.
 */
export function buildSellerRevenuePeriods(
  rows: readonly SellerBucketInput[],
  period: SellerPeriodPreset,
  now: number,
): ChartPeriod<SellerChartKey>[] {
  const start = period === "all" ? 0 : now - Number(period) * DAY_MS;
  const valid = rows
    .map((row) => ({ row, time: Date.parse(row.completedAt) }))
    .filter(({ time }) => Number.isFinite(time) && time >= start && time <= now);

  const todayDay = vnDayIndex(now);

  if (period === "7") {
    const firstDay = todayDay - 6;
    const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: 7 }, (_, i) => {
      const d = firstDay + i;
      return {
        label: formatDayMonthVn(d),
        detailLabel: formatFullDateVn(d),
        amounts: emptySellerAmounts(),
      };
    });
    for (const { row, time } of valid) {
      const idx = Math.max(0, Math.min(6, vnDayIndex(time) - firstDay));
      accumulateSellerRow(buckets[idx].amounts, row);
    }
    return buckets;
  }

  if (period === "30" || period === "90") {
    const stepDays = period === "30" ? 3 : 7;
    const bucketCount = period === "30" ? 10 : 13;
    const totalSpanDays = stepDays * bucketCount;
    const firstDay = todayDay - totalSpanDays + 1;
    const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: bucketCount }, (_, i) => {
      const fromDay = firstDay + i * stepDays;
      const toDay = Math.min(todayDay, fromDay + stepDays - 1);
      return {
        label: formatDayMonthVn(fromDay),
        detailLabel: fromDay === toDay
          ? formatFullDateVn(fromDay)
          : `${formatDayMonthVn(fromDay)} – ${formatFullDateVn(toDay)}`,
        group: formatYearGroupVn(toDay),
        amounts: emptySellerAmounts(),
      };
    });
    for (const { row, time } of valid) {
      const idx = Math.max(0, Math.min(bucketCount - 1, Math.floor((vnDayIndex(time) - firstDay) / stepDays)));
      accumulateSellerRow(buckets[idx].amounts, row);
    }
    return buckets;
  }

  // period === "all"
  if (valid.length === 0) return [];

  const minTime = Math.min(...valid.map((v) => v.time));
  const maxTime = Math.max(...valid.map((v) => v.time), minTime);
  const firstDay = vnDayIndex(minTime);
  const lastDay = Math.max(firstDay, vnDayIndex(maxTime));
  const spanDays = lastDay - firstDay + 1;

  if (spanDays <= 14) {
    const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: spanDays }, (_, i) => {
      const d = firstDay + i;
      return {
        label: formatDayMonthVn(d),
        detailLabel: formatFullDateVn(d),
        group: formatYearGroupVn(d),
        amounts: emptySellerAmounts(),
      };
    });
    for (const { row, time } of valid) {
      const idx = Math.max(0, Math.min(spanDays - 1, vnDayIndex(time) - firstDay));
      accumulateSellerRow(buckets[idx].amounts, row);
    }
    return buckets;
  }

  if (spanDays <= 98) {
    const bucketCount = Math.ceil(spanDays / 7);
    const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: bucketCount }, (_, i) => {
      const fromDay = firstDay + i * 7;
      const toDay = Math.min(lastDay, fromDay + 6);
      return {
        label: formatDayMonthVn(fromDay),
        detailLabel: fromDay === toDay ? formatFullDateVn(fromDay) : `${formatDayMonthVn(fromDay)} – ${formatFullDateVn(toDay)}`,
        group: formatYearGroupVn(toDay),
        amounts: emptySellerAmounts(),
      };
    });
    for (const { row, time } of valid) {
      const idx = Math.max(0, Math.min(bucketCount - 1, Math.floor((vnDayIndex(time) - firstDay) / 7)));
      accumulateSellerRow(buckets[idx].amounts, row);
    }
    return buckets;
  }

  // Monthly buckets in Vietnam timezone
  const minDate = new Date(minTime + VN_OFFSET_MS);
  const maxDate = new Date(maxTime + VN_OFFSET_MS);
  const startYear = minDate.getUTCFullYear();
  const startMonth = minDate.getUTCMonth();
  const totalMonths = (maxDate.getUTCFullYear() - startYear) * 12 + (maxDate.getUTCMonth() - startMonth) + 1;

  if (totalMonths <= 24) {
    const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: totalMonths }, (_, i) => {
      const year = startYear + Math.floor((startMonth + i) / 12);
      const month = ((startMonth + i) % 12) + 1;
      const mm = String(month).padStart(2, "0");
      return {
        label: `${mm}/${String(year).slice(-2)}`,
        detailLabel: `Tháng ${mm}/${year}`,
        group: `Năm ${year}`,
        amounts: emptySellerAmounts(),
      };
    });
    for (const { row, time } of valid) {
      const d = new Date(time + VN_OFFSET_MS);
      const idx = Math.max(0, Math.min(totalMonths - 1, (d.getUTCFullYear() - startYear) * 12 + (d.getUTCMonth() - startMonth)));
      accumulateSellerRow(buckets[idx].amounts, row);
    }
    return buckets;
  }

  // Quarterly buckets when spanning > 2 years
  const startQuarterIndex = startYear * 4 + Math.floor(startMonth / 3);
  const endQuarterIndex = maxDate.getUTCFullYear() * 4 + Math.floor(maxDate.getUTCMonth() / 3);
  const totalQuarters = endQuarterIndex - startQuarterIndex + 1;
  const buckets: ChartPeriod<SellerChartKey>[] = Array.from({ length: totalQuarters }, (_, i) => {
    const qIndex = startQuarterIndex + i;
    const year = Math.floor(qIndex / 4);
    const q = (qIndex % 4) + 1;
    return {
      label: `Q${q}/${String(year).slice(-2)}`,
      detailLabel: `Quý ${q}/${year}`,
      group: `Năm ${year}`,
      amounts: emptySellerAmounts(),
    };
  });
  for (const { row, time } of valid) {
    const d = new Date(time + VN_OFFSET_MS);
    const qIndex = d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3);
    const idx = Math.max(0, Math.min(totalQuarters - 1, qIndex - startQuarterIndex));
    accumulateSellerRow(buckets[idx].amounts, row);
  }
  return buckets;
}

export type SellerBreakdownKey = "net" | "fee" | "shopDiscount" | "productDiscount";

/**
 * Builds mutually exclusive Donut parts for Seller Gross Revenue without double-counting `gross` + `net`.
 */
export function buildSellerStructureParts(periods: readonly ChartPeriod<SellerChartKey>[]): {
  grossTotal: number;
  netTotal: number;
  parts: DonutPart<SellerBreakdownKey>[];
} {
  let grossTotal = 0;
  let netTotal = 0;
  let feeTotal = 0;
  let shopDiscountTotal = 0;
  let productDiscountTotal = 0;

  for (const p of periods) {
    grossTotal += Math.max(0, p.amounts.gross);
    netTotal += Math.max(0, p.amounts.net);
    feeTotal += Math.abs(Math.min(0, p.amounts.fee));
    shopDiscountTotal += Math.abs(Math.min(0, p.amounts.shopDiscount));
    productDiscountTotal += Math.abs(Math.min(0, p.amounts.productDiscount));
  }

  return {
    grossTotal,
    netTotal,
    parts: [
      { key: "net", label: "Thực nhận", color: "#007d48", amount: netTotal },
      { key: "fee", label: "Phí sàn", color: "#0a7281", amount: feeTotal },
      { key: "shopDiscount", label: "Mã giảm giá của shop", color: "#d97706", amount: shopDiscountTotal },
      { key: "productDiscount", label: "Voucher sản phẩm", color: "#d30005", amount: productDiscountTotal },
    ],
  };
}

export type PlatformStructureKey = "retainedFee" | "voucherCoveredByFee" | "netSubsidyLoss";

/**
 * Builds non-overlapping Donut structure for Admin Platform Revenue vs Voucher Subsidy:
 * - Profitable/break-even (`platformFees >= voucherFunding`): splits `platformFees` (100%) into
 *   `Lãi ròng giữ lại` (`platformFees - voucherFunding`) + `Trợ giá từ phí thu` (`voucherFunding`).
 * - Net loss (`voucherFunding > platformFees`): splits total subsidy (`voucherFunding` = 100%) into
 *   `Bù đắp từ phí sàn` (`platformFees`) + `Sàn bù lỗ thêm` (`voucherFunding - platformFees`).
 */
export function buildPlatformRevenueStructure(platformFees: number, voucherFunding: number): {
  centerTitle: string;
  centerTotal: number;
  centerHint: string;
  isLoss: boolean;
  parts: DonutPart<PlatformStructureKey>[];
} {
  const fees = Math.max(0, Number.isFinite(platformFees) ? platformFees : 0);
  const subsidy = Math.max(0, Number.isFinite(voucherFunding) ? voucherFunding : 0);
  const net = fees - subsidy;

  if (net >= 0) {
    const share = fees > 0 ? Math.round((net / fees) * 1000) / 10 : 0;
    return {
      centerTitle: "Phí sàn đã ghi có",
      centerTotal: fees,
      centerHint: fees > 0 ? `Giữ lại ${share.toLocaleString("vi-VN")}% lãi ròng` : "Chưa có phát sinh",
      isLoss: false,
      parts: [
        { key: "retainedFee", label: "Lãi ròng sàn giữ lại", color: "#007d48", amount: net },
        { key: "voucherCoveredByFee", label: "Chi trợ giá voucher", color: "#d30005", amount: subsidy },
      ],
    };
  }

  const loss = subsidy - fees;
  return {
    centerTitle: "Tổng chi trợ giá",
    centerTotal: subsidy,
    centerHint: `Trợ giá vượt phí thu (−${formatCompactVnd(loss)})`,
    isLoss: true,
    parts: [
      { key: "voucherCoveredByFee", label: "Bù đắp từ phí sàn", color: "#0a7281", amount: fees },
      { key: "netSubsidyLoss", label: "Sàn bù lỗ thêm", color: "#d30005", amount: loss },
    ],
  };
}

export type StarDistributionInput = {
  star5: number;
  star4: number;
  star3: number;
  star2: number;
  star1: number;
};

export type StarBarRow = {
  star: 5 | 4 | 3 | 2 | 1;
  count: number;
  /** Exact share in `[0, 1]` of total reviews (`count / total`) — matches displayed `%` 1:1. */
  fillRatio: number;
  percent: number;
};

/**
 * Computes 5★–1★ histogram bars from backend global `distribution` (preferred) or loaded reviews fallback.
 * `fillRatio` is proportional to `total` (`count / total`), never `count / maxBucket`, so a 33% label renders a 33% bar.
 */
export function computeStarDistribution(
  distribution: StarDistributionInput | null | undefined,
  fallbackReviews: readonly { rating: number }[],
): { total: number; bars: StarBarRow[] } {
  const stars = [5, 4, 3, 2, 1] as const;
  const counts = distribution
    ? [
        Math.max(0, distribution.star5 || 0),
        Math.max(0, distribution.star4 || 0),
        Math.max(0, distribution.star3 || 0),
        Math.max(0, distribution.star2 || 0),
        Math.max(0, distribution.star1 || 0),
      ]
    : stars.map((star) => fallbackReviews.filter((r) => Math.round(r.rating) === star).length);

  const total = counts.reduce((sum, n) => sum + n, 0);
  const bars: StarBarRow[] = stars.map((star, index) => {
    const count = counts[index];
    const fillRatio = total > 0 ? Math.max(0, Math.min(1, count / total)) : 0;
    const percent = total > 0 ? Math.round(fillRatio * 100) : 0;
    return { star, count, fillRatio, percent };
  });

  return { total, bars };
}

export const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const HAS_OFFSET_RE = /(?:[zZ]|[+-]\d{2}:\d{2})$/;

const vnPartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type VnDateParts = {
  day: string;
  month: string;
  year: string;
  hour: string;
  minute: string;
  second: string;
};

export function getVnDateParts(value: string | Date | null | undefined): VnDateParts | null {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  const parts = vnPartsFormatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const day = pick("day");
  const month = pick("month");
  const year = pick("year");
  const hour = pick("hour");
  const minute = pick("minute");
  const second = pick("second");
  if (!day || !month || !year || !hour || !minute || !second) return null;
  return { day, month, year, hour, minute, second };
}

/**
 * Formats an instant into Vietnam time (`Asia/Ho_Chi_Minh`, `dd/MM/yyyy HH:mm:ss`).
 * Pure `YYYY-MM-DD` strings are formatted as `dd/MM/yyyy` to avoid shifting UTC midnight to `07:00:00`.
 */
export function formatDateTimeVN(value: string | Date | null | undefined, fallback = "—"): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnly = DATE_ONLY_RE.exec(trimmed);
    if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const parts = getVnDateParts(value);
  if (!parts) return fallback;
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * Formats a date in Vietnam time (`Asia/Ho_Chi_Minh`, `dd/MM/yyyy`).
 */
export function formatDateVN(value: string | Date | null | undefined, fallback = "—"): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnly = DATE_ONLY_RE.exec(trimmed);
    if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const parts = getVnDateParts(value);
  if (!parts) return fallback;
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/**
 * Returns today's calendar date in Vietnam time (`YYYY-MM-DD`), optionally shifted by `offsetDays`.
 */
export function vnIsoDate(offsetDays = 0, nowMs: number = Date.now()): string {
  const parts = getVnDateParts(new Date(nowMs + offsetDays * 86_400_000));
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : "";
}

/**
 * Formats a time of day in Vietnam time (`Asia/Ho_Chi_Minh`, `HH:mm:ss`).
 */
export function formatTimeVN(value: string | Date | null | undefined, fallback = "—"): string {
  const parts = getVnDateParts(value);
  if (!parts) return fallback;
  return `${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * Splits a timestamp into Vietnam `HH:mm:ss` and `dd/MM/yyyy` strings for two-line table cells.
 */
export function formatDateTimeSplitVN(value: string | Date | null | undefined): { time: string; date: string } | null {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  const parts = getVnDateParts(value);
  if (parts) {
    return {
      time: `${parts.hour}:${parts.minute}:${parts.second}`,
      date: `${parts.day}/${parts.month}/${parts.year}`,
    };
  }

  if (typeof value === "string") {
    const tokens = value.trim().split(/\s+/);
    if (tokens.length >= 2) return { time: tokens[0], date: tokens[1] };
    return { time: value, date: "" };
  }
  return null;
}

/**
 * Converts a calendar `YYYY-MM-DD` filter in Vietnam time (`+07:00`) to a UTC ISO boundary.
 */
export function toVnDateBoundaryIso(dateStr?: string | null, endOfDay = false): string | undefined {
  if (!dateStr) return undefined;
  const match = DATE_ONLY_RE.exec(dateStr.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return undefined;
  }
  const suffix = endOfDay ? "T23:59:59.999+07:00" : "T00:00:00.000+07:00";
  const parsed = new Date(`${match[1]}-${match[2]}-${match[3]}${suffix}`);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : undefined;
}

/**
 * Formats an ISO instant or `Date` into `YYYY-MM-DDTHH:mm` in Vietnam time for `<input type="datetime-local">`.
 */
export function toVnDatetimeLocalValue(value?: string | Date | null): string {
  if (value == null) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    const localMatch = LOCAL_INPUT_RE.exec(trimmed);
    if (localMatch && !HAS_OFFSET_RE.test(trimmed)) {
      return `${localMatch[1]}-${localMatch[2]}-${localMatch[3]}T${localMatch[4]}:${localMatch[5]}`;
    }
  }
  const parts = getVnDateParts(value);
  if (!parts) return "";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/**
 * Converts a `<input type="datetime-local">` value interpreted as Vietnam time (`+07:00`) to UTC ISO.
 */
export function vnDatetimeLocalToIso(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (HAS_OFFSET_RE.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }

  const localMatch = LOCAL_INPUT_RE.exec(trimmed);
  if (localMatch) {
    const sec = localMatch[6] ?? "00";
    const parsed = new Date(`${localMatch[1]}-${localMatch[2]}-${localMatch[3]}T${localMatch[4]}:${localMatch[5]}:${sec}+07:00`);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
  }

  const fallback = new Date(trimmed);
  return Number.isFinite(fallback.getTime()) ? fallback.toISOString() : null;
}

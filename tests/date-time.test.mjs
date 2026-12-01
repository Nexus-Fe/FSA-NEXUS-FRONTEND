import assert from "node:assert/strict";
import test from "node:test";
import {
  formatDateTimeSplitVN,
  formatDateTimeVN,
  formatDateVN,
  formatTimeVN,
  toVnDateBoundaryIso,
  toVnDatetimeLocalValue,
  vnDatetimeLocalToIso,
  vnIsoDate,
} from "../src/lib/date-time.ts";

test("formatDateTimeVN formats UTC instants in Asia/Ho_Chi_Minh as dd/MM/yyyy HH:mm:ss", () => {
  assert.equal(formatDateTimeVN("2026-12-01T15:05:09Z"), "01/12/2026 22:05:09");
  // Midnight in VN (17:00 UTC previous day) must use 00:00:00, never 24:00:00
  assert.equal(formatDateTimeVN("2026-11-30T17:00:00Z"), "01/12/2026 00:00:00");
  // Date-only strings stay date-only
  assert.equal(formatDateTimeVN("2026-12-01"), "01/12/2026");
  // Fallbacks
  assert.equal(formatDateTimeVN(null), "—");
  assert.equal(formatDateTimeVN("", "Chưa có dữ liệu"), "Chưa có dữ liệu");
  assert.equal(formatDateTimeVN("not-a-date", "—"), "—");
});

test("formatDateVN and formatTimeVN use Asia/Ho_Chi_Minh with zero-padded dd/MM/yyyy and HH:mm:ss", () => {
  assert.equal(formatDateVN("2026-12-01T18:30:45Z"), "02/12/2026");
  assert.equal(formatDateVN("2026-12-01"), "01/12/2026");
  assert.equal(formatDateVN(null, "Không giới hạn"), "Không giới hạn");

  assert.equal(formatTimeVN("2026-12-01T17:00:05Z"), "00:00:05");
  assert.equal(formatTimeVN("2026-12-01T01:02:03Z"), "08:02:03");
});

test("formatDateTimeSplitVN splits VN time with seconds and dd/MM/yyyy, keeping raw fallback", () => {
  assert.deepEqual(formatDateTimeSplitVN("2026-12-01T16:59:59Z"), {
    time: "23:59:59",
    date: "01/12/2026",
  });
  assert.deepEqual(formatDateTimeSplitVN("legacy text"), { time: "legacy", date: "text" });
  assert.equal(formatDateTimeSplitVN(null), null);
});

test("toVnDateBoundaryIso anchors YYYY-MM-DD boundaries to +07:00", () => {
  assert.equal(toVnDateBoundaryIso("2026-12-01", false), "2026-11-30T17:00:00.000Z");
  assert.equal(toVnDateBoundaryIso("2026-12-01", true), "2026-12-01T16:59:59.999Z");
  assert.equal(toVnDateBoundaryIso("2026-02-30", false), undefined);
  assert.equal(toVnDateBoundaryIso("", false), undefined);
});

test("toVnDatetimeLocalValue and vnDatetimeLocalToIso round-trip UTC ISO via +07:00", () => {
  assert.equal(toVnDatetimeLocalValue("2026-12-01T15:30:00Z"), "2026-12-01T22:30");
  assert.equal(toVnDatetimeLocalValue("2026-12-01T22:30"), "2026-12-01T22:30");
  assert.equal(vnDatetimeLocalToIso("2026-12-01T22:30"), "2026-12-01T15:30:00.000Z");
  assert.equal(vnDatetimeLocalToIso("2026-12-01T22:30:45"), "2026-12-01T15:30:45.000Z");
  assert.equal(vnDatetimeLocalToIso(""), null);
});

test("vnIsoDate returns YYYY-MM-DD in Asia/Ho_Chi_Minh across UTC midnight boundary", () => {
  const vnEarlyMorning = Date.parse("2026-12-01T18:00:00Z"); // 01:00 on 2026-12-02 in VN
  assert.equal(vnIsoDate(0, vnEarlyMorning), "2026-12-02");
  assert.equal(vnIsoDate(7, vnEarlyMorning), "2026-12-09");
});

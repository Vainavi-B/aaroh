import { describe, expect, it } from "vitest";
import {
  addDays,
  dateRange,
  firstOpenDate,
  latestClosableDate,
  localDateOf,
  longestGrace,
} from "../../../lib/streaks/dates";

describe("addDays", () => {
  it("moves forward and backward", () => {
    expect(addDays("2026-12-07", 1)).toBe("2026-12-08");
    expect(addDays("2026-12-07", -7)).toBe("2026-11-30");
  });
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // leap year
  });
});

describe("dateRange", () => {
  it("is inclusive", () =>
    expect(dateRange("2026-12-05", "2026-12-07")).toEqual([
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
    ]));
  it("is empty when from is after to", () =>
    expect(dateRange("2026-12-08", "2026-12-07")).toEqual([]));
});

describe("localDateOf", () => {
  it("uses the group timezone", () => {
    // 20:00 UTC on the 7th is 01:30 IST on the 8th
    expect(localDateOf(new Date("2026-12-07T20:00:00Z"), "Asia/Kolkata")).toBe("2026-12-08");
  });
});

describe("latestClosableDate (IST, grace 180)", () => {
  const tz = "Asia/Kolkata";
  it("at 01:00 on the 8th, the 7th is still open, so the 6th is the newest closable", () =>
    expect(latestClosableDate(new Date("2026-12-07T19:30:00Z"), tz, 180)).toBe("2026-12-06"));
  it("at exactly 03:00 on the 8th, the 7th becomes closable", () =>
    expect(latestClosableDate(new Date("2026-12-07T21:30:00Z"), tz, 180)).toBe("2026-12-07"));
  it("at noon on the 8th, the 7th is closable", () =>
    expect(latestClosableDate(new Date("2026-12-08T06:30:00Z"), tz, 180)).toBe("2026-12-07"));
});

describe("firstOpenDate", () => {
  it("keeps the date when nothing has been closed yet", () => {
    expect(firstOpenDate("2026-12-08", null)).toBe("2026-12-08");
  });
  it("keeps a date that is still open", () => {
    expect(firstOpenDate("2026-12-08", "2026-12-07")).toBe("2026-12-08");
    expect(firstOpenDate("2026-12-09", "2026-12-07")).toBe("2026-12-09");
  });
  it("moves a practice off a closed day onto the first open day", () => {
    expect(firstOpenDate("2026-12-07", "2026-12-07")).toBe("2026-12-08");
    expect(firstOpenDate("2026-12-05", "2026-12-07")).toBe("2026-12-08");
  });
  it("crosses a month end", () => {
    expect(firstOpenDate("2026-12-30", "2026-12-31")).toBe("2027-01-01");
  });
});

describe("longestGrace", () => {
  it("uses the longest grace among members", () => {
    expect(longestGrace([0, 180, 60])).toBe(180);
  });
  it("is zero for a group with no members", () => {
    expect(longestGrace([])).toBe(0);
  });
});

describe("a day closes only after every member's grace is over", () => {
  const tz = "Asia/Kolkata";
  // 2026-12-08 02:00 in India is 2026-12-07 20:30 UTC.
  const now = new Date("2026-12-07T20:30:00.000Z");
  it("is closable for a member with no grace", () => {
    expect(latestClosableDate(now, tz, 0)).toBe("2026-12-07");
  });
  it("is NOT yet closable when a member has a three hour grace", () => {
    expect(latestClosableDate(now, tz, longestGrace([0, 180]))).toBe("2026-12-06");
  });
});

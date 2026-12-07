import { describe, expect, it } from "vitest";
import {
  addDays,
  dateRange,
  latestClosableDate,
  localDateOf,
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

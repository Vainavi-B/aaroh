import { describe, expect, it } from "vitest";
import { practiceDateFor } from "../../../lib/practice/practice-date";

const IST = "Asia/Kolkata";

describe("practiceDateFor", () => {
  it("1:00 AM on the 8th counts for the 7th (grace 180)", () =>
    expect(practiceDateFor(new Date("2026-12-07T19:30:00Z"), IST, 180)).toBe("2026-12-07"));
  it("4:00 AM on the 8th counts for the 8th", () =>
    expect(practiceDateFor(new Date("2026-12-07T22:30:00Z"), IST, 180)).toBe("2026-12-08"));
  it("exactly 3:00 AM is the new day", () =>
    expect(practiceDateFor(new Date("2026-12-07T21:30:00Z"), IST, 180)).toBe("2026-12-08"));
  it("2:59:59 AM is still the previous day", () =>
    expect(practiceDateFor(new Date("2026-12-07T21:29:59Z"), IST, 180)).toBe("2026-12-07"));
  it("zero grace: 11:59 PM stays the same day", () =>
    expect(practiceDateFor(new Date("2026-12-07T18:29:00Z"), IST, 0)).toBe("2026-12-07"));
  it("works for another timezone (New York, 2 AM EST)", () =>
    expect(practiceDateFor(new Date("2026-12-08T07:00:00Z"), "America/New_York", 180)).toBe(
      "2026-12-07",
    ));
  it("survives a daylight-saving jump (New York, 8 March 2026)", () =>
    expect(practiceDateFor(new Date("2026-03-08T07:30:00Z"), "America/New_York", 180)).toBe(
      "2026-03-07",
    ));
  it("gives the same answer on repeated calls (cached formatter)", () => {
    const instant = new Date("2026-12-07T10:00:00Z");
    expect(practiceDateFor(instant, IST, 180)).toBe(practiceDateFor(instant, IST, 180));
  });
});

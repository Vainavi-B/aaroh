import { describe, expect, it } from "vitest";
import {
  POINTS_PER_QUALIFYING_DAY,
  applyPractice,
  awardKey,
  soloAwardKey,
  dateOnly,
} from "../../../lib/practice/progress";

describe("applyPractice", () => {
  it("adds seconds and stays below the goal", () =>
    expect(applyPractice(0, false, 600, 20)).toEqual({
      totalSeconds: 600,
      goalMet: false,
      newlyMet: false,
    }));
  it("two sessions add up: 10 min + 15 min meets a 20 min goal", () => {
    const first = applyPractice(0, false, 600, 20);
    const second = applyPractice(first.totalSeconds, first.goalMet, 900, 20);
    expect(second).toEqual({ totalSeconds: 1500, goalMet: true, newlyMet: true });
  });
  it("meeting the goal exactly counts", () =>
    expect(applyPractice(0, false, 1200, 20).goalMet).toBe(true));
  it("newlyMet is true only the first time (points awarded once)", () => {
    const again = applyPractice(1500, true, 300, 20);
    expect(again.goalMet).toBe(true);
    expect(again.newlyMet).toBe(false);
  });
});

describe("awardKey and dateOnly", () => {
  it("builds the documented idempotency key format", () =>
    expect(awardKey("u1", "g1", "2026-12-07")).toBe("award:u1:g1:2026-12-07"));
  it("converts a date string to UTC midnight", () =>
    expect(dateOnly("2026-12-07").toISOString()).toBe("2026-12-07T00:00:00.000Z"));
  it("awards 10 points per qualifying day", () =>
    expect(POINTS_PER_QUALIFYING_DAY).toBe(10));
});

describe("soloAwardKey", () => {
  it("is one key per person per day, separate from group award keys", () => {
    expect(soloAwardKey("u1", "2026-12-07")).toBe("award-solo:u1:2026-12-07");
    expect(soloAwardKey("u1", "2026-12-07")).not.toBe(awardKey("u1", "g1", "2026-12-07"));
  });
});

import { describe, expect, it } from "vitest";
import {
  DAILY_GOAL_MINUTES,
  DAILY_GOAL_SECONDS,
  DEFAULT_GRACE_MINUTES,
  MAX_GRACE_MINUTES,
} from "../../../lib/practice/goals";
import { applyPractice } from "../../../lib/practice/progress";

describe("the fixed daily goal", () => {
  it("is 30 minutes for every group and the solo streak", () => {
    expect(DAILY_GOAL_MINUTES).toBe(30);
    expect(DAILY_GOAL_SECONDS).toBe(1800);
  });
  it("keeps a sensible default and maximum grace", () => {
    expect(DEFAULT_GRACE_MINUTES).toBe(180);
    expect(MAX_GRACE_MINUTES).toBe(360);
    expect(DEFAULT_GRACE_MINUTES).toBeLessThanOrEqual(MAX_GRACE_MINUTES);
  });
  it("adds up several practices in one day against the goal", () => {
    const first = applyPractice(0, false, 20 * 60, DAILY_GOAL_MINUTES);
    expect(first.goalMet).toBe(false);
    const second = applyPractice(first.totalSeconds, first.goalMet, 15 * 60, DAILY_GOAL_MINUTES);
    expect(second.totalSeconds).toBe(35 * 60);
    expect(second.goalMet).toBe(true);
    expect(second.newlyMet).toBe(true);
  });
  it("lets one person practise longer than another without changing the rule", () => {
    const oneHour = applyPractice(0, false, 60 * 60, DAILY_GOAL_MINUTES);
    const fortyFive = applyPractice(0, false, 45 * 60, DAILY_GOAL_MINUTES);
    expect(oneHour.goalMet).toBe(true);
    expect(fortyFive.goalMet).toBe(true);
  });
  it("does not count 29 minutes", () => {
    expect(applyPractice(0, false, 29 * 60, DAILY_GOAL_MINUTES).goalMet).toBe(false);
  });
});

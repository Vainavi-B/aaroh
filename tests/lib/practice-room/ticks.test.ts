import { describe, expect, it } from "vitest";
import {
  MAX_BPM,
  MIN_BPM,
  bpmFromTaps,
  clampBpm,
  describeTick,
  plainPattern,
  secondsPerTick,
} from "../../../lib/practice-room/ticks";

describe("clampBpm and secondsPerTick", () => {
  it("keeps tempo inside the allowed range and whole", () => {
    expect(clampBpm(5)).toBe(MIN_BPM);
    expect(clampBpm(999)).toBe(MAX_BPM);
    expect(clampBpm(100.6)).toBe(101);
  });
  it("60 bpm with 1 click per beat is one second per click", () =>
    expect(secondsPerTick(60, 1)).toBe(1));
  it("120 bpm with 4 clicks per beat is 0.125 s per click", () =>
    expect(secondsPerTick(120, 4)).toBeCloseTo(0.125, 10));
  it("a whole beat always lasts 60 / bpm seconds whatever the gati", () => {
    for (const gati of [1, 2, 3, 4, 5, 7]) {
      expect(secondsPerTick(90, gati) * gati).toBeCloseTo(60 / 90, 10);
    }
  });
});

describe("describeTick", () => {
  const pattern = plainPattern(3);
  it("marks the first click of each beat as the beat", () => {
    expect(describeTick(pattern, 4, 0)).toMatchObject({ isBeat: true, beatIndex: 0, subIndex: 0 });
    expect(describeTick(pattern, 4, 1)).toMatchObject({ isBeat: false, beatIndex: 0, subIndex: 1 });
    expect(describeTick(pattern, 4, 4)).toMatchObject({ isBeat: true, beatIndex: 1, subIndex: 0 });
  });
  it("wraps around at the end of the cycle and counts cycles", () => {
    // 3 beats x 2 clicks = 6 clicks per cycle
    expect(describeTick(pattern, 2, 6)).toMatchObject({ beatIndex: 0, cycle: 1 });
    expect(describeTick(pattern, 2, 13)).toMatchObject({ beatIndex: 0, subIndex: 1, cycle: 2 });
  });
});

describe("plainPattern", () => {
  it("accents only the first beat", () => {
    const p = plainPattern(4);
    expect(p.map((b) => b.accent)).toEqual([2, 0, 0, 0]);
    expect(p.map((b) => b.label)).toEqual(["1", "2", "3", "4"]);
  });
  it("limits the bar to 1 to 12 beats", () => {
    expect(plainPattern(0)).toHaveLength(1);
    expect(plainPattern(40)).toHaveLength(12);
  });
});

describe("bpmFromTaps", () => {
  it("needs at least two taps", () => {
    expect(bpmFromTaps([])).toBeNull();
    expect(bpmFromTaps([1000])).toBeNull();
  });
  it("500 ms between taps is 120 bpm", () =>
    expect(bpmFromTaps([0, 500, 1000, 1500])).toBe(120));
  it("a long pause starts a new run", () =>
    expect(bpmFromTaps([0, 100, 10_000, 10_600, 11_200])).toBe(100));
});

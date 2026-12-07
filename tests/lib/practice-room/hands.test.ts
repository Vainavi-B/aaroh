import { describe, expect, it } from "vitest";
import { foldedFor, isFolded, moveSeconds, poseFor } from "../../../lib/practice-room/hands";
import { THALAMS } from "../../../lib/practice-room/thalam";
import type { Beat } from "../../../lib/practice-room/ticks";

const finger = (n: number): Beat => ({ gesture: "finger", label: `Finger ${n}`, accent: 0 });

describe("hands", () => {
  it("rests when there is no beat", () => expect(poseFor(null)).toEqual({ kind: "idle" }));
  it("maps each gesture to a pose", () => {
    expect(poseFor({ gesture: "clap", label: "Clap", accent: 1 })).toEqual({ kind: "clap" });
    expect(poseFor({ gesture: "wave", label: "Wave", accent: 0 })).toEqual({ kind: "wave" });
    expect(poseFor({ gesture: "rest", label: "Rest", accent: 0 })).toEqual({ kind: "rest" });
    expect(poseFor(finger(2))).toEqual({ kind: "finger", folded: 2 });
    expect(poseFor({ gesture: "count", label: "3", accent: 0 })).toEqual({ kind: "idle" });
  });
  it("reads the finger number from the label and keeps it between 1 and 4", () => {
    expect(foldedFor(finger(1))).toBe(1);
    expect(foldedFor(finger(3))).toBe(3);
    expect(foldedFor(finger(9))).toBe(4);
    expect(foldedFor({ gesture: "finger", label: "Finger", accent: 0 })).toBe(1);
  });
  it("folds the little finger first", () => {
    const folded = (n: number) => [0, 1, 2, 3].map((i) => isFolded(i, n));
    expect(folded(1)).toEqual([false, false, false, true]);
    expect(folded(2)).toEqual([false, false, true, true]);
    expect(folded(3)).toEqual([false, true, true, true]);
    expect(folded(4)).toEqual([true, true, true, true]);
  });
  it("keeps the movement quick but visible at any tempo", () => {
    expect(moveSeconds(30)).toBe(0.28);
    expect(moveSeconds(240)).toBeCloseTo(0.125, 5);
    expect(moveSeconds(10000)).toBe(0.08);
  });
  it("every beat of every thalam gets a pose", () => {
    for (const t of THALAMS) for (const b of t.beats) expect(poseFor(b).kind).not.toBe("idle");
  });
});

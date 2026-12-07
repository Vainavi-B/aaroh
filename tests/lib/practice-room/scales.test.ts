import { describe, expect, it } from "vitest";
import { SCALES, keysFor, noteFrequency, scaleById, swaraLabel } from "../../../lib/practice-room/scales";

describe("scales", () => {
  it("every scale starts on Sa, rises, and stays within one octave", () => {
    for (const s of SCALES) {
      expect(s.offsets[0]).toBe(0);
      expect([...s.offsets].sort((a, b) => a - b)).toEqual(s.offsets);
      expect(Math.max(...s.offsets)).toBeLessThan(12);
    }
  });
  it("Shankarabharanam is the major scale", () =>
    expect(scaleById("shankarabharanam").offsets).toEqual([0, 2, 4, 5, 7, 9, 11]));
  it("Mohanam has five notes", () => expect(scaleById("mohanam").offsets).toHaveLength(5));
  it("falls back to the first scale for an unknown id", () =>
    expect(scaleById("nope").id).toBe(SCALES[0].id));
  it("adds the upper Sa as the last key", () => {
    const keys = keysFor(scaleById("mohanam"));
    expect(keys[keys.length - 1]).toBe(12);
    expect(keys).toHaveLength(6);
  });
  it("names the swaras", () => {
    expect(swaraLabel(0)).toBe("S");
    expect(swaraLabel(7)).toBe("P");
    expect(swaraLabel(12)).toBe("S'");
    expect(swaraLabel(4)).toBe("G3");
  });
  it("the upper Sa is exactly double the frequency, and Pa is about 1.4983", () => {
    expect(noteFrequency(200, 12)).toBeCloseTo(400, 8);
    expect(noteFrequency(200, 7) / 200).toBeCloseTo(1.4983, 3);
  });
});

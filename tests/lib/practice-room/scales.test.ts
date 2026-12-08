import { describe, expect, it } from "vitest";
import { SCALES, keysFor, madhyamaOf, noteFrequency, scaleById, swaraLabel } from "../../../lib/practice-room/scales";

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
  it("finds M1 or M2 as the Ma of a scale, or none", () => {
    expect(madhyamaOf(scaleById("shankarabharanam"))).toBe(5);
    expect(madhyamaOf(scaleById("kalyani"))).toBe(6);
    expect(madhyamaOf(scaleById("madhyamavathi"))).toBe(5);
    expect(madhyamaOf(scaleById("mohanam"))).toBeNull();
    expect(madhyamaOf(scaleById("hamsadhwani"))).toBeNull();
  });
  it("the Ma of every scale is one of its keys, so Sa + Ma always lights a key", () => {
    for (const s of SCALES) {
      const ma = madhyamaOf(s);
      if (ma !== null) expect(keysFor(s)).toContain(ma);
    }
  });
});

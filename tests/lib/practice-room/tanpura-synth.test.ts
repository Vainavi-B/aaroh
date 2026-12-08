import { describe, expect, it } from "vitest";
import { renderTanpuraString, toneCutoff } from "../../../lib/practice-room/tanpura-synth";

const RATE = 8000;
const rms = (data: Float32Array, from: number, to: number) => {
  let sum = 0;
  const a = Math.floor(from * RATE);
  const b = Math.floor(to * RATE);
  for (let i = a; i < b; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / (b - a));
};

describe("renderTanpuraString", () => {
  const data = renderTanpuraString(110, RATE, 8);

  it("returns the requested number of samples", () => expect(data).toHaveLength(8 * RATE));
  it("contains only finite numbers inside -1 and 1", () => {
    let peak = 0;
    for (const v of data) {
      expect(Number.isFinite(v)).toBe(true);
      peak = Math.max(peak, Math.abs(v));
    }
    expect(peak).toBeLessThanOrEqual(0.86);
    expect(peak).toBeGreaterThan(0.5);
  });
  it("starts quietly (no click) and ends silent", () => {
    expect(Math.abs(data[0])).toBeLessThan(0.01);
    expect(Math.abs(data[data.length - 1])).toBeLessThan(0.001);
  });
  it("rings for a long time: still audible after 5 seconds, but quieter than at the start", () => {
    const start = rms(data, 0.1, 0.6);
    const late = rms(data, 5, 5.5);
    expect(late).toBeGreaterThan(0.02);
    expect(late).toBeLessThan(start);
  });
  it("is identical every time it is rendered", () => {
    const again = renderTanpuraString(110, RATE, 8);
    expect(again[12345]).toBe(data[12345]);
  });
  it("does not blow up for a high note (harmonics above the limit are skipped)", () => {
    const high = renderTanpuraString(1500, RATE, 1);
    for (const v of high) expect(Number.isFinite(v)).toBe(true);
  });

  it("is softer than before: little energy in the high harmonics compared with the fundamental", () => {
    // Compare energy of a 110 Hz note with its 15th harmonic region using a simple DFT at two frequencies.
    const dft = (hz: number) => {
      let re = 0;
      let im = 0;
      const n = Math.floor(0.5 * RATE);
      const start = Math.floor(1 * RATE);
      for (let i = 0; i < n; i++) {
        const angle = (2 * Math.PI * hz * i) / RATE;
        re += data[start + i] * Math.cos(angle);
        im += data[start + i] * Math.sin(angle);
      }
      return Math.hypot(re, im);
    };
    expect(dft(110 * 12)).toBeLessThan(dft(110) * 0.25);
  });
});

describe("toneCutoff", () => {
  it("runs from warm to bright", () => {
    expect(toneCutoff(0)).toBeCloseTo(900, 5);
    expect(toneCutoff(1)).toBeCloseTo(7000, 5);
  });
  it("rises smoothly with brightness", () => {
    expect(toneCutoff(0.25)).toBeLessThan(toneCutoff(0.5));
    expect(toneCutoff(0.5)).toBeLessThan(toneCutoff(0.75));
  });
  it("keeps out-of-range values inside the range", () => {
    expect(toneCutoff(-3)).toBeCloseTo(900, 5);
    expect(toneCutoff(9)).toBeCloseTo(7000, 5);
  });
});

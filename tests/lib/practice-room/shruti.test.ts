import { describe, expect, it } from "vitest";
import { saFrequency, tanpuraStrings } from "../../../lib/practice-room/shruti";

describe("saFrequency", () => {
  it("high range C is middle C (about 261.63 Hz)", () =>
    expect(saFrequency(0, "high")).toBeCloseTo(261.63, 1));
  it("A in the mid range is 220 Hz", () => expect(saFrequency(9, "mid")).toBeCloseTo(220, 5));
  it("each range is exactly one octave apart", () => {
    expect(saFrequency(2, "mid") / saFrequency(2, "low")).toBeCloseTo(2, 10);
    expect(saFrequency(2, "high") / saFrequency(2, "mid")).toBeCloseTo(2, 10);
  });
  it("clamps the note to 0 to 11", () => {
    expect(saFrequency(-3, "mid")).toBe(saFrequency(0, "mid"));
    expect(saFrequency(40, "mid")).toBe(saFrequency(11, "mid"));
  });
});

describe("tanpuraStrings", () => {
  const sa = 200;
  it("plays Pa, Sa, Sa, low Sa by default", () =>
    expect(tanpuraStrings(sa, "pa")).toEqual([150, 200, 200, 100]));
  it("Ma and Ni change only the first string", () => {
    expect(tanpuraStrings(sa, "ma")[0]).toBeCloseTo(133.333, 2);
    expect(tanpuraStrings(sa, "ni")[0]).toBeCloseTo(187.5, 5);
    expect(tanpuraStrings(sa, "ni").slice(1)).toEqual([200, 200, 100]);
  });
});

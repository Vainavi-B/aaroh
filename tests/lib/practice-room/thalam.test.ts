import { describe, expect, it } from "vitest";
import { THALAMS, thalamById } from "../../../lib/practice-room/thalam";

describe("thalams", () => {
  it("has the right number of beats", () => {
    expect(thalamById("aadi").beats).toHaveLength(8);
    expect(thalamById("rupakam").beats).toHaveLength(3);
    expect(thalamById("khanda-chapu").beats).toHaveLength(5);
    expect(thalamById("misra-chapu").beats).toHaveLength(7);
  });
  it("every cycle starts on an accented clap (sama)", () => {
    for (const t of THALAMS) {
      expect(t.beats[0]).toMatchObject({ gesture: "clap", accent: 2 });
      expect(t.beats.slice(1).every((b) => b.accent !== 2)).toBe(true);
    }
  });
  it("Aadi: clap, 3 finger counts, clap, wave, clap, wave", () => {
    expect(thalamById("aadi").beats.map((b) => b.label)).toEqual([
      "Clap", "Finger 1", "Finger 2", "Finger 3", "Clap", "Wave", "Clap", "Wave",
    ]);
  });
  it("Rupakam is clap, clap, wave", () =>
    expect(thalamById("rupakam").beats.map((b) => b.label)).toEqual(["Clap", "Clap", "Wave"]));
  it("Khanda Chapu is clap, rest, clap, clap, rest", () =>
    expect(thalamById("khanda-chapu").beats.map((b) => b.label)).toEqual(["Clap", "Rest", "Clap", "Clap", "Rest"]));
  it("Misra Chapu is clap, wave, wave, clap, rest, clap, rest", () =>
    expect(thalamById("misra-chapu").beats.map((b) => b.label)).toEqual([
      "Clap", "Wave", "Wave", "Clap", "Rest", "Clap", "Rest",
    ]));
  it("falls back to Aadi for an unknown id", () => expect(thalamById("nope").id).toBe("aadi"));
});

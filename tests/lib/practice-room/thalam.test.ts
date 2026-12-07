import { describe, expect, it } from "vitest";
import { THALAMS, thalamById } from "../../../lib/practice-room/thalam";

const claps = (id: string) =>
  thalamById(id).beats.flatMap((b, i) => (b.gesture === "clap" ? [i + 1] : []));

describe("thalams", () => {
  it("has the right number of beats", () => {
    expect(thalamById("aadi").beats).toHaveLength(8);
    expect(thalamById("rupakam").beats).toHaveLength(6);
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
  it("Rupakam claps on beats 1 and 3", () => expect(claps("rupakam")).toEqual([1, 3]));
  it("Khanda Chapu (2 + 3) claps on beats 1 and 3", () => expect(claps("khanda-chapu")).toEqual([1, 3]));
  it("Misra Chapu (3 + 2 + 2) claps on beats 1, 4 and 6", () => expect(claps("misra-chapu")).toEqual([1, 4, 6]));
  it("falls back to Aadi for an unknown id", () => expect(thalamById("nope").id).toBe("aadi"));
});

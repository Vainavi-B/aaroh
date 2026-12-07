import { describe, expect, it } from "vitest";
import { blankToNull, MAX_TAG_LENGTH, MAX_TAGS, normalizeTags } from "../../../lib/profile/tags";

describe("normalizeTags", () => {
  it("trims and drops empty entries", () =>
    expect(normalizeTags(["  Veena ", "", "   "])).toEqual(["Veena"]));
  it("removes duplicates ignoring case and keeps the first spelling", () =>
    expect(normalizeTags(["Violin", "violin", "VIOLIN", "Flute"])).toEqual(["Violin", "Flute"]));
  it("collapses inner spaces", () =>
    expect(normalizeTags(["Indian   fusion"])).toEqual(["Indian fusion"]));
  it("caps the number of tags", () =>
    expect(normalizeTags(Array.from({ length: 20 }, (_, i) => `Tag${i}`))).toHaveLength(MAX_TAGS));
  it("caps the length of one tag", () =>
    expect(normalizeTags(["x".repeat(100)])[0]).toHaveLength(MAX_TAG_LENGTH));
});

describe("blankToNull", () => {
  it("turns blank text into null", () => expect(blankToNull("   ")).toBeNull());
  it("keeps real text trimmed", () => expect(blankToNull("  Chennai ")).toBe("Chennai"));
});

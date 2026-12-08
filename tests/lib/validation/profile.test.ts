import { describe, expect, it } from "vitest";
import { updateProfileSchema } from "../../../lib/validation/profile";

const valid = {
  name: "Meera",
  locality: "Chennai",
  instruments: ["Veena", "Vocals"],
  genres: ["Carnatic"],
  experienceYears: 12,
  bio: "Practising every morning.",
  openToTeaching: false,
  isPublic: true,
  graceMinutes: 180,
};

describe("updateProfileSchema", () => {
  it("accepts a complete profile", () =>
    expect(updateProfileSchema.safeParse(valid).success).toBe(true));
  it("accepts empty text and no experience", () =>
    expect(
      updateProfileSchema.safeParse({ ...valid, locality: "", bio: "", experienceYears: null }).success,
    ).toBe(true));
  it("rejects an empty name", () =>
    expect(updateProfileSchema.safeParse({ ...valid, name: "  " }).success).toBe(false));
  it("rejects more than 6 instruments", () =>
    expect(
      updateProfileSchema.safeParse({ ...valid, instruments: ["a", "b", "c", "d", "e", "f", "g"] }).success,
    ).toBe(false));
  it("rejects a bio over 400 characters", () =>
    expect(updateProfileSchema.safeParse({ ...valid, bio: "x".repeat(401) }).success).toBe(false));
  it("rejects negative or silly years", () => {
    expect(updateProfileSchema.safeParse({ ...valid, experienceYears: -1 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ ...valid, experienceYears: 200 }).success).toBe(false);
  });
  it("requires an explicit public or private choice", () => {
    const { isPublic, ...rest } = valid;
    void isPublic;
    expect(updateProfileSchema.safeParse(rest).success).toBe(false);
  });
  it("requires an explicit open-to-teaching choice", () => {
    const { openToTeaching, ...rest } = valid;
    void openToTeaching;
    expect(updateProfileSchema.safeParse(rest).success).toBe(false);
    expect(updateProfileSchema.safeParse({ ...valid, openToTeaching: "yes" }).success).toBe(false);
  });
  it("accepts a personal grace window from 0 to 360 minutes", () => {
    for (const graceMinutes of [0, 30, 180, 360]) {
      expect(updateProfileSchema.safeParse({ ...valid, graceMinutes }).success).toBe(true);
    }
  });
  it("rejects a grace window outside 0 to 360 or with a fraction", () => {
    for (const graceMinutes of [-1, 361, 1.5, "180"]) {
      expect(updateProfileSchema.safeParse({ ...valid, graceMinutes }).success).toBe(false);
    }
  });
  it("requires the grace window to be sent", () => {
    const { graceMinutes, ...rest } = valid;
    void graceMinutes;
    expect(updateProfileSchema.safeParse(rest).success).toBe(false);
  });
  it("rejects unknown fields (such as trying to set an id)", () =>
    expect(updateProfileSchema.safeParse({ ...valid, userId: "x" }).success).toBe(false));
});

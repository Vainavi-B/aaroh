import { describe, expect, it } from "vitest";
import {
  createGroupSchema,
  groupNameSchema,
  inviteCodeSchema,
  joinByInviteCodeSchema,
  removeMemberSchema,
  transferOwnershipSchema,
  timezoneSchema,
} from "../../../lib/validation/groups";

describe("group validation schemas", () => {
  it("trims group names and enforces the 1-to-60 character range", () => {
    expect(groupNameSchema.parse("  Practice Room  ")).toBe("Practice Room");
    expect(groupNameSchema.safeParse("   ").success).toBe(false);
    expect(groupNameSchema.safeParse("a".repeat(61)).success).toBe(false);
  });

  it("accepts valid IANA timezones and rejects unknown zones", () => {
    expect(timezoneSchema.parse("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(timezoneSchema.safeParse("Mars/Olympus_Mons").success).toBe(false);
  });

  it("normalizes invite codes and validates the unambiguous format", () => {
    expect(inviteCodeSchema.parse("  abcd2345  ")).toBe("ABCD2345");
    expect(
      joinByInviteCodeSchema.parse({ inviteCode: " abcd2345 " }),
    ).toEqual({ inviteCode: "ABCD2345" });
    expect(inviteCodeSchema.safeParse("ABCD01IL").success).toBe(false);
    expect(inviteCodeSchema.safeParse("SHORT").success).toBe(false);
  });

  it("validates ownership-transfer IDs and trimmed removal reasons", () => {
    const newOwnerId = "46cb457a-0b03-4c25-98dc-e73459bde1f3";
    expect(transferOwnershipSchema.parse({ newOwnerId })).toEqual({
      newOwnerId,
    });
    expect(
      transferOwnershipSchema.safeParse({ newOwnerId: "not-a-uuid" }).success,
    ).toBe(false);

    expect(removeMemberSchema.parse({ reason: "  Inactive member  " })).toEqual(
      { reason: "Inactive member" },
    );
    expect(removeMemberSchema.safeParse({ reason: "no" }).success).toBe(false);
    expect(removeMemberSchema.safeParse({ reason: "x".repeat(201) }).success).toBe(
      false,
    );
  });

  it("validates optional settings, bounds, integer values, and visibility", () => {
    const minimal = createGroupSchema.parse({ name: "  Guitar  " });
    expect(minimal).toEqual({ name: "Guitar" });

    expect(
      createGroupSchema.safeParse({
        name: "Piano",
        timezone: "UTC",
        dailyGoalMinutes: 1,
        graceMinutes: 0,
        visibility: "PUBLIC",
      }).success,
    ).toBe(true);
    expect(
      createGroupSchema.safeParse({
        name: "Drums",
        dailyGoalMinutes: 240,
        graceMinutes: 360,
        visibility: "PRIVATE",
      }).success,
    ).toBe(true);

    for (const dailyGoalMinutes of [0, 241, 1.5]) {
      expect(
        createGroupSchema.safeParse({
          name: "Practice",
          dailyGoalMinutes,
        }).success,
      ).toBe(false);
    }

    for (const graceMinutes of [-1, 361, 1.5]) {
      expect(
        createGroupSchema.safeParse({
          name: "Practice",
          graceMinutes,
        }).success,
      ).toBe(false);
    }

    expect(
      createGroupSchema.safeParse({
        name: "Practice",
        visibility: "FRIENDS",
      }).success,
    ).toBe(false);
  });
});

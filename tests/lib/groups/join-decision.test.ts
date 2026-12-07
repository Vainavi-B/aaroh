import { describe, expect, it } from "vitest";
import { decideJoin } from "../../../lib/groups/rules";

const memberId = "user-123";

describe("decideJoin", () => {
  it("rejects a user who has reached the active-group cap", () => {
    expect(decideJoin(null, 5, 0)).toBe("active_group_limit");
  });

  it("rejects a group that has reached the active-member cap", () => {
    expect(decideJoin(null, 0, 20)).toBe("group_full");
  });

  it("rejects an existing active member", () => {
    expect(
      decideJoin(
        { userId: memberId, status: "ACTIVE", removedById: null },
        1,
        1,
      ),
    ).toBe("already_member");
  });

  it("rejects a membership removed by someone else", () => {
    expect(
      decideJoin(
        { userId: memberId, status: "REMOVED", removedById: "owner-456" },
        0,
        1,
      ),
    ).toBe("removed_by_owner");
  });

  it("allows a removed member to rejoin and reuse their membership row", () => {
    expect(
      decideJoin(
        { userId: memberId, status: "REMOVED", removedById: memberId },
        0,
        1,
      ),
    ).toBe("rejoin");
  });

  it("allows a first-time member to create a membership row", () => {
    expect(decideJoin(null, 0, 1)).toBe("create");
  });
});

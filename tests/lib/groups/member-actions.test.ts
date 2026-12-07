import { describe, expect, it } from "vitest";
import {
  decideLeave,
  decideListMembers,
  decideRemove,
  decideTransfer,
  type GroupActionMembership,
} from "../../../lib/groups/rules";

const ownerId = "owner-123";
const memberId = "member-456";
const activeMember: GroupActionMembership = {
  role: "MEMBER",
  status: "ACTIVE",
};
const activeOwner: GroupActionMembership = {
  role: "OWNER",
  status: "ACTIVE",
};
const removedMember: GroupActionMembership = {
  role: "MEMBER",
  status: "REMOVED",
};

describe("group member permission decisions", () => {
  it("allows member listing only for an active membership", () => {
    expect(decideListMembers(activeMember)).toBe("allow");
    expect(decideListMembers(null)).toBe("not_member");
    expect(decideListMembers(removedMember)).toBe("not_member");
  });

  it("allows only active non-owners to leave", () => {
    expect(decideLeave(activeMember, memberId, ownerId)).toBe("leave");
    expect(decideLeave(null, memberId, ownerId)).toBe("not_member");
    expect(decideLeave(removedMember, memberId, ownerId)).toBe("not_member");
    expect(decideLeave(activeOwner, ownerId, ownerId)).toBe(
      "owner_cannot_leave",
    );
    expect(decideLeave(activeMember, ownerId, ownerId)).toBe(
      "owner_cannot_leave",
    );
  });

  it("allows only the active owner to remove another active member", () => {
    expect(
      decideRemove(null, activeMember, ownerId, memberId, ownerId),
    ).toBe("not_member");
    expect(
      decideRemove(removedMember, activeMember, ownerId, memberId, ownerId),
    ).toBe("not_member");
    expect(
      decideRemove(activeMember, activeMember, memberId, memberId, ownerId),
    ).toBe("forbidden");
    expect(
      decideRemove(activeOwner, activeOwner, ownerId, ownerId, ownerId),
    ).toBe("self_removal");
    expect(
      decideRemove(activeOwner, null, ownerId, memberId, ownerId),
    ).toBe("target_not_member");
    expect(
      decideRemove(activeOwner, removedMember, ownerId, memberId, ownerId),
    ).toBe("target_not_member");
    expect(
      decideRemove(activeOwner, activeMember, ownerId, memberId, ownerId),
    ).toBe("remove");
    expect(
      decideRemove(activeOwner, activeMember, ownerId, memberId, "other-owner"),
    ).toBe("forbidden");
  });

  it("allows ownership transfer only to another active member by the owner", () => {
    expect(decideTransfer(null, activeMember, ownerId, memberId, ownerId)).toBe(
      "not_member",
    );
    expect(
      decideTransfer(activeMember, activeMember, memberId, ownerId, ownerId),
    ).toBe("forbidden");
    expect(decideTransfer(activeOwner, null, ownerId, memberId, ownerId)).toBe(
      "target_not_member",
    );
    expect(
      decideTransfer(activeOwner, removedMember, ownerId, memberId, ownerId),
    ).toBe("target_not_member");
    expect(
      decideTransfer(activeOwner, activeOwner, ownerId, ownerId, ownerId),
    ).toBe("already_owner");
    expect(
      decideTransfer(activeOwner, activeMember, ownerId, memberId, ownerId),
    ).toBe("transfer");
    expect(
      decideTransfer(
        activeOwner,
        activeMember,
        ownerId,
        memberId,
        "other-owner",
      ),
    ).toBe("forbidden");
  });
});

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  decideLeave,
  decideListMembers,
  decideRemove,
  decideTransfer,
} from "@/lib/groups/rules";

type LockedGroupResult =
  | { kind: "user_missing" }
  | { kind: "group_missing" }
  | { kind: "locked"; ownerId: string };

async function lockUserThenGroup(
  transaction: Prisma.TransactionClient,
  userId: string,
  groupId: string,
): Promise<LockedGroupResult> {
  const users = await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM "users"
    WHERE id = ${userId}::uuid
    FOR UPDATE
  `;

  if (users.length === 0) {
    return { kind: "user_missing" };
  }

  const groups = await transaction.$queryRaw<Array<{ ownerId: string }>>`
    SELECT owner_id AS "ownerId"
    FROM "groups"
    WHERE id = ${groupId}::uuid
    FOR UPDATE
  `;

  const group = groups[0];
  return group ? { kind: "locked", ownerId: group.ownerId } : { kind: "group_missing" };
}

export type GroupMembersResult =
  | { kind: "user_missing" | "group_missing" | "not_member" }
  | {
      kind: "members";
      members: Array<{
        userId: string;
        name: string;
        role: "OWNER" | "MEMBER";
        joinedAt: Date;
        currentStreak: number;
        longestStreak: number;
      }>;
    };

export async function listActiveGroupMembers(
  userId: string,
  groupId: string,
): Promise<GroupMembersResult> {
  return prisma.$transaction(async (transaction) => {
    const locked = await lockUserThenGroup(transaction, userId, groupId);
    if (locked.kind !== "locked") {
      return locked;
    }

    const membership = await transaction.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true, status: true },
    });

    if (decideListMembers(membership) === "not_member") {
      return { kind: "not_member" };
    }

    const rows = await transaction.groupMember.findMany({
      where: { groupId, status: "ACTIVE" },
      orderBy: { joinedAt: "asc" },
      select: {
        userId: true,
        user: { select: { name: true } },
        role: true,
        joinedAt: true,
        currentStreak: true,
        longestStreak: true,
      },
    });

    return {
      kind: "members",
      members: rows.map((row) => ({
        userId: row.userId,
        name: row.user.name,
        role: row.role,
        joinedAt: row.joinedAt,
        currentStreak: row.currentStreak,
        longestStreak: row.longestStreak,
      })),
    };
  });
}

export type LeaveGroupResult =
  | { kind: "user_missing" | "group_missing" | "not_member" }
  | { kind: "owner_cannot_leave" }
  | { kind: "left"; removedAt: Date };

export async function leaveGroup(
  userId: string,
  groupId: string,
): Promise<LeaveGroupResult> {
  return prisma.$transaction(async (transaction) => {
    const locked = await lockUserThenGroup(transaction, userId, groupId);
    if (locked.kind !== "locked") {
      return locked;
    }

    const membership = await transaction.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true, status: true },
    });
    const decision = decideLeave(membership, userId, locked.ownerId);

    if (decision !== "leave") {
      return { kind: decision };
    }

    const removedAt = new Date();
    await transaction.groupMember.update({
      where: { groupId_userId: { groupId, userId } },
      data: {
        status: "REMOVED",
        removedAt,
        removedById: null,
        removedReason: null,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId: userId,
        groupId,
        action: "MEMBER_LEFT",
      },
    });

    return { kind: "left", removedAt };
  });
}

export type TransferOwnershipResult =
  | { kind: "user_missing" | "group_missing" | "not_member" }
  | { kind: "forbidden" | "target_not_member" | "already_owner" }
  | { kind: "transferred"; groupId: string; ownerId: string };

export async function transferGroupOwnership(
  actorId: string,
  groupId: string,
  newOwnerId: string,
): Promise<TransferOwnershipResult> {
  return prisma.$transaction(async (transaction) => {
    const locked = await lockUserThenGroup(transaction, actorId, groupId);
    if (locked.kind !== "locked") {
      return locked;
    }

    const [actorMembership, targetMembership] = await Promise.all([
      transaction.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: actorId } },
        select: { role: true, status: true },
      }),
      transaction.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: newOwnerId } },
        select: { role: true, status: true },
      }),
    ]);

    const decision = decideTransfer(
      actorMembership,
      targetMembership,
      actorId,
      newOwnerId,
      locked.ownerId,
    );
    if (decision !== "transfer") {
      return { kind: decision };
    }

    await transaction.group.update({
      where: { id: groupId },
      data: { ownerId: newOwnerId },
    });
    await transaction.groupMember.update({
      where: { groupId_userId: { groupId, userId: actorId } },
      data: { role: "MEMBER" },
    });
    await transaction.groupMember.update({
      where: { groupId_userId: { groupId, userId: newOwnerId } },
      data: { role: "OWNER" },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        groupId,
        targetUserId: newOwnerId,
        action: "OWNERSHIP_TRANSFERRED",
      },
    });

    return { kind: "transferred", groupId, ownerId: newOwnerId };
  });
}

export type RemoveGroupMemberResult =
  | { kind: "user_missing" | "group_missing" | "not_member" }
  | {
      kind:
        | "forbidden"
        | "self_removal"
        | "target_not_member";
    }
  | { kind: "removed"; groupId: string; userId: string };

export async function removeGroupMember(
  actorId: string,
  groupId: string,
  targetUserId: string,
  reason: string,
): Promise<RemoveGroupMemberResult> {
  return prisma.$transaction(async (transaction) => {
    const locked = await lockUserThenGroup(transaction, actorId, groupId);
    if (locked.kind !== "locked") {
      return locked;
    }

    const [actorMembership, targetMembership] = await Promise.all([
      transaction.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: actorId } },
        select: { role: true, status: true },
      }),
      transaction.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: targetUserId } },
        select: { role: true, status: true },
      }),
    ]);

    const decision = decideRemove(
      actorMembership,
      targetMembership,
      actorId,
      targetUserId,
      locked.ownerId,
    );
    if (decision !== "remove") {
      return { kind: decision };
    }

    const removedAt = new Date();
    await transaction.groupMember.update({
      where: { groupId_userId: { groupId, userId: targetUserId } },
      data: {
        status: "REMOVED",
        removedAt,
        removedById: actorId,
        removedReason: reason,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        groupId,
        targetUserId,
        action: "MEMBER_REMOVED",
        reason,
      },
    });

    return { kind: "removed", groupId, userId: targetUserId };
  });
}

import { prisma } from "@/lib/db/prisma";
import { decideJoin } from "@/lib/groups/rules";

export type GroupJoinTarget =
  | { kind: "id"; groupId: string }
  | { kind: "inviteCode"; inviteCode: string };

export type GroupJoinResult =
  | {
      kind: "joined";
      groupId: string;
      joinedAt: Date;
      rejoined: boolean;
    }
  | { kind: "user_missing" }
  | {
      kind: "not_found";
      reason: "group_not_found" | "private_group";
    }
  | { kind: "active_group_limit"; groupId: string }
  | { kind: "group_full"; groupId: string }
  | { kind: "already_member"; groupId: string }
  | { kind: "removed_by_owner"; groupId: string };

export async function joinGroupTransaction(
  userId: string,
  target: GroupJoinTarget,
): Promise<GroupJoinResult> {
  return prisma.$transaction(async (transaction) => {
    const lockedUsers = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "users"
      WHERE id = ${userId}::uuid
      FOR UPDATE
    `;

    if (lockedUsers.length === 0) {
      return { kind: "user_missing" };
    }

    const lockedGroups =
      target.kind === "id"
        ? await transaction.$queryRaw<
            Array<{ id: string; visibility: "PUBLIC" | "PRIVATE" }>
          >`
            SELECT id, visibility::text AS visibility
            FROM "groups"
            WHERE id = ${target.groupId}::uuid
            FOR UPDATE
          `
        : await transaction.$queryRaw<
            Array<{ id: string; visibility: "PUBLIC" | "PRIVATE" }>
          >`
            SELECT id, visibility::text AS visibility
            FROM "groups"
            WHERE invite_code = ${target.inviteCode}
            FOR UPDATE
          `;

    const group = lockedGroups[0];
    if (!group) {
      return { kind: "not_found", reason: "group_not_found" };
    }

    if (target.kind === "id" && group.visibility !== "PUBLIC") {
      return { kind: "not_found", reason: "private_group" };
    }

    const existingMembership = await transaction.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: group.id,
          userId,
        },
      },
      select: {
        userId: true,
        status: true,
        removedById: true,
      },
    });

    const activeCount = await transaction.groupMember.count({
      where: { userId, status: "ACTIVE" },
    });
    const groupSize = await transaction.groupMember.count({
      where: { groupId: group.id, status: "ACTIVE" },
    });
    const decision = decideJoin(
      existingMembership,
      activeCount,
      groupSize,
    );

    if (decision === "active_group_limit") {
      return { kind: "active_group_limit", groupId: group.id };
    }
    if (decision === "group_full") {
      return { kind: "group_full", groupId: group.id };
    }
    if (decision === "already_member") {
      return { kind: "already_member", groupId: group.id };
    }
    if (decision === "removed_by_owner") {
      return { kind: "removed_by_owner", groupId: group.id };
    }

    const joinedAt = new Date();
    const membership =
      decision === "rejoin"
        ? await transaction.groupMember.update({
            where: {
              groupId_userId: {
                groupId: group.id,
                userId,
              },
            },
            data: {
              status: "ACTIVE",
              role: "MEMBER",
              joinedAt,
              removedAt: null,
              removedById: null,
              removedReason: null,
              currentStreak: 0,
              lastQualifiedDate: null,
            },
            select: { joinedAt: true },
          })
        : await transaction.groupMember.create({
            data: {
              groupId: group.id,
              userId,
              role: "MEMBER",
              status: "ACTIVE",
              joinedAt,
            },
            select: { joinedAt: true },
          });

    await transaction.auditLog.create({
      data: {
        actorId: userId,
        groupId: group.id,
        action: "MEMBER_JOINED",
      },
    });

    return {
      kind: "joined",
      groupId: group.id,
      joinedAt: membership.joinedAt,
      rejoined: decision === "rejoin",
    };
  });
}

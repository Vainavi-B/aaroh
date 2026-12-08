import { DAILY_GOAL_MINUTES, DEFAULT_GRACE_MINUTES } from "../practice/goals";

export const MAX_ACTIVE_GROUPS = 5;
export const MAX_ACTIVE_GROUP_MEMBERS = 20;
export const MAX_INVITE_CODE_ATTEMPTS = 5;

export const DEFAULT_GROUP_SETTINGS = {
  // Stored for old rows only; the real goal is DAILY_GOAL_MINUTES and grace is per user.
  dailyGoalMinutes: DAILY_GOAL_MINUTES,
  graceMinutes: DEFAULT_GRACE_MINUTES,
  visibility: "PRIVATE" as const,
};

export type ExistingJoinMembership = {
  userId: string;
  status: "ACTIVE" | "REMOVED";
  removedById: string | null;
};

export type JoinDecision =
  | "active_group_limit"
  | "group_full"
  | "already_member"
  | "removed_by_owner"
  | "rejoin"
  | "create";

export function decideJoin(
  existingMembership: ExistingJoinMembership | null,
  activeCount: number,
  groupSize: number,
): JoinDecision {
  if (activeCount >= MAX_ACTIVE_GROUPS) {
    return "active_group_limit";
  }

  if (groupSize >= MAX_ACTIVE_GROUP_MEMBERS) {
    return "group_full";
  }

  if (existingMembership?.status === "ACTIVE") {
    return "already_member";
  }

  if (
    existingMembership?.status === "REMOVED" &&
    existingMembership.removedById !== null &&
    existingMembership.removedById !== existingMembership.userId
  ) {
    return "removed_by_owner";
  }

  return existingMembership ? "rejoin" : "create";
}

export type GroupActionMembership = {
  role: "OWNER" | "MEMBER";
  status: "ACTIVE" | "REMOVED";
};

export function decideListMembers(
  membership: GroupActionMembership | null,
): "allow" | "not_member" {
  return membership?.status === "ACTIVE" ? "allow" : "not_member";
}

export function decideLeave(
  membership: GroupActionMembership | null,
  userId: string,
  groupOwnerId: string,
): "not_member" | "owner_cannot_leave" | "leave" {
  if (!membership || membership.status !== "ACTIVE") {
    return "not_member";
  }

  if (membership.role === "OWNER" || userId === groupOwnerId) {
    return "owner_cannot_leave";
  }

  return "leave";
}

export function decideRemove(
  actorMembership: GroupActionMembership | null,
  targetMembership: GroupActionMembership | null,
  actorId: string,
  targetUserId: string,
  groupOwnerId: string,
):
  | "not_member"
  | "forbidden"
  | "self_removal"
  | "target_not_member"
  | "remove" {
  if (!actorMembership || actorMembership.status !== "ACTIVE") {
    return "not_member";
  }

  if (
    actorId !== groupOwnerId ||
    actorMembership.role !== "OWNER"
  ) {
    return "forbidden";
  }

  if (actorId === targetUserId) {
    return "self_removal";
  }

  if (!targetMembership || targetMembership.status !== "ACTIVE") {
    return "target_not_member";
  }

  return "remove";
}

export function decideTransfer(
  actorMembership: GroupActionMembership | null,
  targetMembership: GroupActionMembership | null,
  actorId: string,
  newOwnerId: string,
  groupOwnerId: string,
):
  | "not_member"
  | "forbidden"
  | "target_not_member"
  | "already_owner"
  | "transfer" {
  if (!actorMembership || actorMembership.status !== "ACTIVE") {
    return "not_member";
  }

  if (
    actorId !== groupOwnerId ||
    actorMembership.role !== "OWNER"
  ) {
    return "forbidden";
  }

  if (!targetMembership || targetMembership.status !== "ACTIVE") {
    return "target_not_member";
  }

  if (actorId === newOwnerId) {
    return "already_owner";
  }

  return "transfer";
}

export const MAX_ACTIVE_GROUPS = 5;
export const MAX_ACTIVE_GROUP_MEMBERS = 20;
export const MAX_INVITE_CODE_ATTEMPTS = 5;

export const DEFAULT_GROUP_SETTINGS = {
  dailyGoalMinutes: 20,
  graceMinutes: 180,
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

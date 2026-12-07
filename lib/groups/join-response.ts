import type { GroupJoinResult } from "@/lib/db/group-joins";
import {
  MAX_ACTIVE_GROUPS,
  MAX_ACTIVE_GROUP_MEMBERS,
} from "@/lib/groups/rules";
import { jsonWithRequestId } from "@/lib/logging/request-id";

export function groupJoinResponse(
  result: GroupJoinResult,
  requestId: string,
): Response {
  if (result.kind === "joined") {
    return jsonWithRequestId(
      {
        groupId: result.groupId,
        status: "ACTIVE",
        role: "MEMBER",
        joinedAt: result.joinedAt,
        rejoined: result.rejoined,
      },
      requestId,
      { status: 200 },
    );
  }

  switch (result.kind) {
    case "user_missing":
      return jsonWithRequestId(
        { error: "Unauthorized" },
        requestId,
        { status: 401 },
      );
    case "not_found":
      return jsonWithRequestId(
        { error: "Not found" },
        requestId,
        { status: 404 },
      );
    case "active_group_limit":
      return jsonWithRequestId(
        { error: "Active group limit reached", limit: MAX_ACTIVE_GROUPS },
        requestId,
        { status: 409 },
      );
    case "group_full":
      return jsonWithRequestId(
        {
          error: "Group is full",
          limit: MAX_ACTIVE_GROUP_MEMBERS,
        },
        requestId,
        { status: 409 },
      );
    case "already_member":
      return jsonWithRequestId(
        { error: "Already a member" },
        requestId,
        { status: 409 },
      );
    case "removed_by_owner":
      return jsonWithRequestId(
        { error: "You were removed from this group" },
        requestId,
        { status: 403 },
      );
  }
}

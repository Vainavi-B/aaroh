import { requireUser } from "@/lib/auth/current-user";
import { listActiveGroupMembers } from "@/lib/db/group-member-actions";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { groupIdSchema } from "@/lib/validation/groups";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type MembersRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  request: NextRequest,
  { params }: MembersRouteContext,
) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  if (!groupIdSchema.safeParse(id).success) {
    return jsonWithRequestId({ error: "Not found" }, requestId, {
      status: 404,
    });
  }

  let result;
  try {
    result = await listActiveGroupMembers(auth.user.id, id);
  } catch (error) {
    requestLogger.error(
      {
        event: "group_members_list_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        groupId: id,
        userId: auth.user.id,
      },
      "group_members_list_error",
    );
    throw error;
  }

  if (result.kind !== "members") {
    requestLogger.info(
      {
        event: "group_members_list_not_found",
        groupId: id,
        userId: auth.user.id,
      },
      "group_members_list_not_found",
    );
    return jsonWithRequestId({ error: "Not found" }, requestId, {
      status: result.kind === "user_missing" ? 401 : 404,
    });
  }

  requestLogger.info(
    {
      event: "group_members_listed",
      count: result.members.length,
      groupId: id,
      userId: auth.user.id,
    },
    "group_members_listed",
  );
  return jsonWithRequestId({ members: result.members }, requestId);
}

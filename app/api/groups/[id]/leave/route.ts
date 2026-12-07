import { requireUser } from "@/lib/auth/current-user";
import { leaveGroup } from "@/lib/db/group-member-actions";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { groupIdSchema } from "@/lib/validation/groups";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type LeaveRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(
  request: NextRequest,
  { params }: LeaveRouteContext,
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
    result = await leaveGroup(auth.user.id, id);
  } catch (error) {
    requestLogger.error(
      {
        event: "member_leave_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        groupId: id,
        userId: auth.user.id,
      },
      "member_leave_error",
    );
    throw error;
  }

  if (result.kind === "left") {
    requestLogger.info(
      { event: "member_left", groupId: id, userId: auth.user.id },
      "member_left",
    );
    return jsonWithRequestId(
      { groupId: id, status: "REMOVED", removedAt: result.removedAt },
      requestId,
    );
  }

  const status =
    result.kind === "owner_cannot_leave"
      ? 409
      : result.kind === "user_missing"
        ? 401
        : 404;
  const error =
    result.kind === "owner_cannot_leave"
      ? "Owners cannot leave; transfer ownership first"
      : result.kind === "user_missing"
        ? "Unauthorized"
        : "Not found";

  requestLogger.warn(
    {
      event: "member_leave_rejected",
      groupId: id,
      reason: result.kind,
      userId: auth.user.id,
    },
    "member_leave_rejected",
  );
  return jsonWithRequestId({ error }, requestId, { status });
}

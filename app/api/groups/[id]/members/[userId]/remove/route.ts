import { requireUser } from "@/lib/auth/current-user";
import { removeGroupMember } from "@/lib/db/group-member-actions";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import {
  groupIdSchema,
  removeMemberSchema,
} from "@/lib/validation/groups";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

type RemoveMemberRouteContext = {
  params: Promise<{ id: string; userId: string }>;
};

export async function POST(
  request: NextRequest,
  { params }: RemoveMemberRouteContext,
) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id, userId } = await params;
  if (
    !groupIdSchema.safeParse(id).success ||
    !groupIdSchema.safeParse(userId).success
  ) {
    return jsonWithRequestId({ error: "Not found" }, requestId, {
      status: 404,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithRequestId({ error: "Malformed JSON" }, requestId, {
      status: 400,
    });
  }

  const parsed = removeMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithRequestId(
      {
        error: "Invalid input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      requestId,
      { status: 400 },
    );
  }

  let result;
  try {
    result = await removeGroupMember(
      auth.user.id,
      id,
      userId,
      parsed.data.reason,
    );
  } catch (error) {
    requestLogger.error(
      {
        event: "member_remove_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        groupId: id,
        targetUserId: userId,
        userId: auth.user.id,
      },
      "member_remove_error",
    );
    throw error;
  }

  if (result.kind === "removed") {
    requestLogger.info(
      {
        event: "member_removed",
        groupId: id,
        targetUserId: userId,
        userId: auth.user.id,
      },
      "member_removed",
    );
    return jsonWithRequestId(
      { groupId: result.groupId, userId: result.userId, status: "REMOVED" },
      requestId,
    );
  }

  const status =
    result.kind === "forbidden"
      ? 403
      : result.kind === "self_removal"
        ? 400
        : result.kind === "user_missing"
          ? 401
          : 404;
  const error =
    result.kind === "forbidden"
      ? "Forbidden"
      : result.kind === "self_removal"
        ? "Cannot remove yourself"
        : result.kind === "user_missing"
          ? "Unauthorized"
          : "Not found";

  requestLogger.warn(
    {
      event: "member_remove_rejected",
      groupId: id,
      reason: result.kind,
      targetUserId: userId,
      userId: auth.user.id,
    },
    "member_remove_rejected",
  );
  return jsonWithRequestId({ error }, requestId, { status });
}

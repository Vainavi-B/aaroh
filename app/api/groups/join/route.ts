import {
  joinGroupTransaction,
  type GroupJoinResult,
} from "@/lib/db/group-joins";
import { groupJoinResponse } from "@/lib/groups/join-response";
import { requireUser } from "@/lib/auth/current-user";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { joinByInviteCodeSchema } from "@/lib/validation/groups";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithRequestId(
      { error: "Malformed JSON" },
      requestId,
      { status: 400 },
    );
  }

  const parsed = joinByInviteCodeSchema.safeParse(body);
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

  let result: GroupJoinResult;
  try {
    result = await joinGroupTransaction(auth.user.id, {
      kind: "inviteCode",
      inviteCode: parsed.data.inviteCode,
    });
  } catch (error) {
    requestLogger.error(
      {
        event: "group_join_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        userId: auth.user.id,
      },
      "group_join_error",
    );
    throw error;
  }

  if (result.kind === "joined") {
    requestLogger.info(
      {
        event: "group_joined",
        groupId: result.groupId,
        rejoined: result.rejoined,
        userId: auth.user.id,
      },
      "group_joined",
    );
  } else {
    requestLogger.warn(
      {
        event: "group_join_rejected",
        groupId: "groupId" in result ? result.groupId : undefined,
        reason: result.kind === "not_found" ? result.reason : result.kind,
        userId: auth.user.id,
      },
      "group_join_rejected",
    );
  }

  return groupJoinResponse(result, requestId);
}

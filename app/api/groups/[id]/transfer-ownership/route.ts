import { requireUser } from "@/lib/auth/current-user";
import { transferGroupOwnership } from "@/lib/db/group-member-actions";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import {
  groupIdSchema,
  transferOwnershipSchema,
} from "@/lib/validation/groups";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

type TransferRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(
  request: NextRequest,
  { params }: TransferRouteContext,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithRequestId({ error: "Malformed JSON" }, requestId, {
      status: 400,
    });
  }

  const parsed = transferOwnershipSchema.safeParse(body);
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
    result = await transferGroupOwnership(
      auth.user.id,
      id,
      parsed.data.newOwnerId,
    );
  } catch (error) {
    requestLogger.error(
      {
        event: "ownership_transfer_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        groupId: id,
        userId: auth.user.id,
      },
      "ownership_transfer_error",
    );
    throw error;
  }

  if (result.kind === "transferred") {
    requestLogger.info(
      {
        event: "ownership_transferred",
        groupId: id,
        targetUserId: result.ownerId,
        userId: auth.user.id,
      },
      "ownership_transferred",
    );
    return jsonWithRequestId(
      { groupId: result.groupId, ownerId: result.ownerId },
      requestId,
    );
  }

  const status =
    result.kind === "forbidden"
      ? 403
      : result.kind === "already_owner"
        ? 409
        : result.kind === "user_missing"
          ? 401
          : 404;
  const error =
    result.kind === "forbidden"
      ? "Forbidden"
      : result.kind === "already_owner"
        ? "Already the owner"
        : result.kind === "user_missing"
          ? "Unauthorized"
          : "Not found";

  requestLogger.warn(
    {
      event: "ownership_transfer_rejected",
      groupId: id,
      reason: result.kind,
      userId: auth.user.id,
    },
    "ownership_transfer_rejected",
  );
  return jsonWithRequestId({ error }, requestId, { status });
}

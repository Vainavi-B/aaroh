import { requireUser } from "@/lib/auth/current-user";
import { stopSession } from "@/lib/db/practice-sessions";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { sessionJson } from "@/lib/practice/session-response";
import { sessionIdSchema, stopSessionSchema } from "@/lib/validation/practice";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

type StopRouteContext = {
  params: Promise<{ id: string }>;
};

// POST /api/practice-sessions/[id]/stop
// Optional JSON body: { micSummary: { activeSeconds, totalSeconds, activePct } }
// Idempotent: stopping an already-stopped session returns the same result.
export async function POST(request: NextRequest, { params }: StopRouteContext) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  if (!sessionIdSchema.safeParse(id).success) {
    return jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });
  }

  // The body is optional, so an empty body is fine.
  const text = await request.text();
  let body: unknown = {};
  if (text.trim() !== "") {
    try {
      body = JSON.parse(text);
    } catch {
      return jsonWithRequestId({ error: "Malformed JSON" }, requestId, {
        status: 400,
      });
    }
  }

  const parsed = stopSessionSchema.safeParse(body);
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
    result = await stopSession(auth.user.id, id, parsed.data.micSummary);
  } catch (error) {
    requestLogger.error(
      {
        event: "session_stop_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        sessionId: id,
        userId: auth.user.id,
      },
      "session_stop_error",
    );
    throw error;
  }

  switch (result.kind) {
    case "stopped":
      requestLogger.info(
        {
          event: "session_stopped",
          sessionId: id,
          userId: auth.user.id,
          durationSeconds: result.session.durationSeconds,
          countsTowardStreak: result.countsTowardStreak,
          groupsUpdated: result.progress.length,
        },
        "session_stopped",
      );
      return jsonWithRequestId(
        {
          session: sessionJson(result.session),
          countsTowardStreak: result.countsTowardStreak,
          progress: result.progress,
          solo: result.solo,
        },
        requestId,
      );

    case "already_stopped":
      return jsonWithRequestId(
        { session: sessionJson(result.session), alreadyStopped: true },
        requestId,
      );

    case "expired":
      requestLogger.warn(
        { event: "session_expired", sessionId: id, userId: auth.user.id },
        "session_expired",
      );
      return jsonWithRequestId(
        {
          session: sessionJson(result.session),
          expired: true,
          countsTowardStreak: false,
        },
        requestId,
      );

    case "illegal":
      return jsonWithRequestId(
        { error: "This session was never started" },
        requestId,
        { status: 409 },
      );

    case "not_found":
      return jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });

    case "user_missing":
      return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
  }
}

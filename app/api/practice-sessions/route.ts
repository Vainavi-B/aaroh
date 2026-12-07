import { requireUser } from "@/lib/auth/current-user";
import { startSession } from "@/lib/db/practice-sessions";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { sessionJson } from "@/lib/practice/session-response";
import { idempotencyKeySchema } from "@/lib/validation/practice";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// POST /api/practice-sessions  (header: Idempotency-Key)
// Starts a practice. The SERVER records startedAt; the browser never counts.
export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const key = idempotencyKeySchema.safeParse(
    request.headers.get("idempotency-key") ?? "",
  );
  if (!key.success) {
    return jsonWithRequestId(
      {
        error:
          "Idempotency-Key header is required: 8 to 100 characters from letters, digits, dot, underscore, hyphen",
      },
      requestId,
      { status: 400 },
    );
  }

  let result;
  try {
    result = await startSession(auth.user.id, key.data);
  } catch (error) {
    requestLogger.error(
      {
        event: "session_start_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
        userId: auth.user.id,
      },
      "session_start_error",
    );
    throw error;
  }

  if (result.kind === "started") {
    requestLogger.info(
      { event: "session_started", sessionId: result.session.id, userId: auth.user.id },
      "session_started",
    );
    return jsonWithRequestId(
      { session: sessionJson(result.session) },
      requestId,
      { status: 201 },
    );
  }

  if (result.kind === "replayed") {
    requestLogger.info(
      { event: "session_start_replayed", sessionId: result.session.id, userId: auth.user.id },
      "session_start_replayed",
    );
    return jsonWithRequestId(
      { session: sessionJson(result.session), replayed: true },
      requestId,
    );
  }

  if (result.kind === "already_running") {
    requestLogger.warn(
      { event: "session_start_rejected", reason: "already_running", userId: auth.user.id },
      "session_start_rejected",
    );
    return jsonWithRequestId(
      {
        error: "A practice session is already running",
        session: sessionJson(result.session),
      },
      requestId,
      { status: 409 },
    );
  }

  return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
}

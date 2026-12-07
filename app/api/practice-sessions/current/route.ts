import { requireUser } from "@/lib/auth/current-user";
import { getCurrentSession } from "@/lib/db/practice-sessions";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { sessionJson } from "@/lib/practice/session-response";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// GET /api/practice-sessions/current
// The running session (if any) with elapsed time computed by the server.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const result = await getCurrentSession(auth.user.id);

  if (result.kind === "running") {
    return jsonWithRequestId(
      {
        session: sessionJson(result.session),
        elapsedSeconds: result.elapsedSeconds,
        serverTime: result.serverTime,
      },
      requestId,
    );
  }
  if (result.kind === "none") {
    return jsonWithRequestId(
      { session: null, serverTime: result.serverTime },
      requestId,
    );
  }
  return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
}

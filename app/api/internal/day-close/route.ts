import { runDayClose } from "@/lib/db/day-close";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const MIN_SECRET_LENGTH = 16;

function secretMatches(provided: string, expected: string): boolean {
  // Hash both sides first: the digests always have the same length, so the
  // comparison takes the same time whether or not the guess is close.
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

// POST /api/internal/day-close
// Header: Authorization: Bearer <DAY_CLOSE_SECRET>. Called by a scheduler, not by users.
// Outside production only, a body { "asOf": "<ISO time>" } pretends it is that moment
// so the rules can be demonstrated without waiting for midnight.
export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });

  const expected = process.env.DAY_CLOSE_SECRET ?? "";
  if (expected.length < MIN_SECRET_LENGTH) {
    requestLogger.error({ event: "day_close_not_configured" }, "day_close_not_configured");
    return jsonWithRequestId({ error: "Day close is not configured" }, requestId, {
      status: 503,
    });
  }

  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secretMatches(provided, expected)) {
    requestLogger.warn({ event: "day_close_unauthorized" }, "day_close_unauthorized");
    return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
  }

  let now = new Date();
  if (process.env.NODE_ENV !== "production") {
    const text = await request.text();
    if (text.trim() !== "") {
      try {
        const parsed = JSON.parse(text) as { asOf?: string };
        if (parsed.asOf) {
          const asOf = new Date(parsed.asOf);
          if (Number.isNaN(asOf.getTime())) {
            return jsonWithRequestId({ error: "asOf is not a valid time" }, requestId, {
              status: 400,
            });
          }
          now = asOf;
        }
      } catch {
        return jsonWithRequestId({ error: "Malformed JSON" }, requestId, { status: 400 });
      }
    }
  }

  const startedAt = Date.now();
  const summary = await runDayClose(now);
  requestLogger.info(
    { event: "day_close_finished", ...summary, failedGroups: summary.failedGroups.length, ms: Date.now() - startedAt },
    "day_close_finished",
  );
  return jsonWithRequestId({ asOf: now, ...summary }, requestId);
}

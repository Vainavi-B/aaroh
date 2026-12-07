import { requireUser } from "@/lib/auth/current-user";
import { purchaseFreeze } from "@/lib/db/wallet";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { idempotencyKeySchema } from "@/lib/validation/practice";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// POST /api/wallet/freezes  (header: Idempotency-Key)
// Spends 50 points to buy one freeze (a "cheat day"); at most 3 held at once.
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

  const result = await purchaseFreeze(auth.user.id, key.data);

  switch (result.kind) {
    case "purchased":
      requestLogger.info(
        { event: "freeze_purchased", userId: auth.user.id },
        "freeze_purchased",
      );
      return jsonWithRequestId(result.balances, requestId, { status: 201 });
    case "replayed":
      return jsonWithRequestId({ ...result.balances, replayed: true }, requestId);
    case "insufficient_points":
      return jsonWithRequestId(
        {
          error: "Not enough points",
          missing: result.missing,
          ...result.balances,
        },
        requestId,
        { status: 409 },
      );
    case "at_max":
      return jsonWithRequestId(
        { error: "You already hold the maximum number of freezes", ...result.balances },
        requestId,
        { status: 409 },
      );
    case "user_missing":
      return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
  }
}

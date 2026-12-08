import { requireUser } from "@/lib/auth/current-user";
import { countPendingReceived } from "@/lib/db/contact-requests";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// GET /api/contact-requests/count: how many requests are waiting for your answer.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }
  return jsonWithRequestId({ pending: await countPendingReceived(auth.user.id) }, requestId);
}

import { requireUser } from "@/lib/auth/current-user";
import { getOverview } from "@/lib/db/profile";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// GET /api/profile/overview: your streaks, groups, practice totals and wallet.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }
  return jsonWithRequestId(await getOverview(auth.user.id), requestId);
}

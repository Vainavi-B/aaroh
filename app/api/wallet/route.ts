import { requireUser } from "@/lib/auth/current-user";
import { readBalances } from "@/lib/db/wallet";
import { prisma } from "@/lib/db/prisma";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { FREEZE_COST_POINTS, MAX_FREEZES } from "@/lib/streaks/wallet-rules";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// GET /api/wallet  ->  { points, freezes, freezeCost, maxFreezes }
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }
  const balances = await readBalances(prisma, auth.user.id);
  return jsonWithRequestId(
    { ...balances, freezeCost: FREEZE_COST_POINTS, maxFreezes: MAX_FREEZES },
    requestId,
  );
}

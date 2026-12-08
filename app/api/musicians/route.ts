import { requireUser } from "@/lib/auth/current-user";
import { searchMusicians } from "@/lib/db/discover";
import { filterSummary, parseDiscoverQuery } from "@/lib/discover/filters";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

// GET /api/musicians?q=&locality=&instrument=&genre=&teaching=1&minYears=&sort=&page=
// Searches PUBLIC profiles only. You must be signed in. What people typed into the
// filters is never logged, only which filters were used.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const parsed = parseDiscoverQuery(request.nextUrl.searchParams);
  if (!parsed.ok) {
    return jsonWithRequestId({ error: parsed.error }, requestId, { status: 400 });
  }

  const result = await searchMusicians(auth.user.id, parsed.filters);
  logger.child({ requestId }).info(
    {
      event: "musician_search",
      userId: auth.user.id,
      filters: filterSummary(parsed.filters),
      resultCount: result.results.length,
      total: result.total,
    },
    "musician_search",
  );
  return jsonWithRequestId(result, requestId);
}

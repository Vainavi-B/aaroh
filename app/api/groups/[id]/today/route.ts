import { requireUser } from "@/lib/auth/current-user";
import { getGroupToday } from "@/lib/db/today";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { groupIdSchema } from "@/lib/validation/groups";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

// GET /api/groups/[id]/today
// Who has practised on the group's current practice date. Members only.
export async function GET(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  if (!groupIdSchema.safeParse(id).success) {
    return jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });
  }

  const result = await getGroupToday(auth.user.id, id);
  if (result.kind === "not_found") {
    return jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });
  }
  return jsonWithRequestId(result, requestId);
}

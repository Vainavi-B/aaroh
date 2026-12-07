import { requireUser } from "@/lib/auth/current-user";
import { getPublicProfile } from "@/lib/db/profile";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { sessionIdSchema } from "@/lib/validation/practice";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

// GET /api/users/[id]/profile
// Public profiles are visible to any signed-in user. A private profile, and a
// user that does not exist, both answer 404, so nobody can probe for accounts.
export async function GET(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  const notFound = () =>
    jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });
  if (!sessionIdSchema.safeParse(id).success) {
    return notFound();
  }

  const profile = await getPublicProfile(auth.user.id, id);
  return profile ? jsonWithRequestId(profile, requestId) : notFound();
}

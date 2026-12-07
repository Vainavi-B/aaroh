import { requireUser } from "@/lib/auth/current-user";
import { getMyProfile, saveMyProfile } from "@/lib/db/profile";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { updateProfileSchema } from "@/lib/validation/profile";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

// GET /api/profile: your own profile, including private fields.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }
  const profile = await getMyProfile(auth.user.id);
  if (!profile) {
    return jsonWithRequestId({ error: "Unauthorized" }, requestId, { status: 401 });
  }
  return jsonWithRequestId(profile, requestId);
}

// PUT /api/profile: replace your profile. Free text is never written to the logs.
export async function PUT(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithRequestId({ error: "Malformed JSON" }, requestId, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithRequestId(
      { error: "Invalid input", fieldErrors: z.flattenError(parsed.error).fieldErrors },
      requestId,
      { status: 400 },
    );
  }

  await saveMyProfile(auth.user.id, parsed.data);
  requestLogger.info(
    { event: "profile_saved", userId: auth.user.id, isPublic: parsed.data.isPublic },
    "profile_saved",
  );
  return jsonWithRequestId(await getMyProfile(auth.user.id), requestId);
}

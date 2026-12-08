import { requireUser } from "@/lib/auth/current-user";
import { createRefusalMessage, REFUSAL_STATUS } from "@/lib/contact/rules";
import { createContactRequest, getMyContactRequests } from "@/lib/db/contact-requests";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { createContactRequestSchema } from "@/lib/validation/contact";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

// GET /api/contact-requests: requests sent to you and requests you sent.
export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }
  return jsonWithRequestId(await getMyContactRequests(auth.user.id), requestId);
}

// POST /api/contact-requests: ask a musician with a public profile for contact details.
// What the person wrote is never logged.
export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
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

  const parsed = createContactRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithRequestId(
      { error: "Invalid input", fieldErrors: z.flattenError(parsed.error).fieldErrors },
      requestId,
      { status: 400 },
    );
  }

  const result = await createContactRequest(auth.user.id, parsed.data);
  if (result.kind === "refused") {
    return jsonWithRequestId({ error: createRefusalMessage(result.reason) }, requestId, {
      status: REFUSAL_STATUS[result.reason],
    });
  }

  logger.child({ requestId }).info(
    { event: "contact_request_created", userId: auth.user.id, contactRequestId: result.id },
    "contact_request_created",
  );
  return jsonWithRequestId({ id: result.id, status: "PENDING" }, requestId, { status: 201 });
}

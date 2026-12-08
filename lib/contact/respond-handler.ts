import { requireUser } from "@/lib/auth/current-user";
import { respondToContactRequest } from "@/lib/db/contact-requests";
import type { RespondAction } from "@/lib/contact/rules";
import { logger } from "@/lib/logging/logger";
import { getRequestId, jsonWithRequestId } from "@/lib/logging/request-id";
import { sessionIdSchema } from "@/lib/validation/practice";
import { approveContactRequestSchema } from "@/lib/validation/contact";
import type { NextRequest } from "next/server";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

/** Shared by the approve, decline and cancel routes. Contact text is never logged. */
export async function handleRespond(request: NextRequest, { params }: Context, action: RespondAction) {
  const requestId = getRequestId(request);
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  const notFound = () => jsonWithRequestId({ error: "Not found" }, requestId, { status: 404 });
  if (!sessionIdSchema.safeParse(id).success) {
    return notFound();
  }

  let sharedContact: string | null = null;
  if (action === "approve") {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonWithRequestId({ error: "Malformed JSON" }, requestId, { status: 400 });
    }
    const parsed = approveContactRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonWithRequestId(
        { error: "Invalid input", fieldErrors: z.flattenError(parsed.error).fieldErrors },
        requestId,
        { status: 400 },
      );
    }
    sharedContact = parsed.data.sharedContact;
  }

  const result = await respondToContactRequest(auth.user.id, id, action, sharedContact);
  if (result.kind === "not_found") return notFound();
  if (result.kind === "not_pending") {
    return jsonWithRequestId(
      { error: "This request was already answered or withdrawn." },
      requestId,
      { status: 409 },
    );
  }

  logger.child({ requestId }).info(
    { event: `contact_request_${action}`, userId: auth.user.id, contactRequestId: id },
    `contact_request_${action}`,
  );
  return jsonWithRequestId({ id, status: result.status }, requestId);
}

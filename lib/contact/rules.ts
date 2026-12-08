// Who may ask whom for contact details, and who may answer. Pure: no database.
//
// The rules, in plain words:
//   * you can only ask someone whose profile is public, and never yourself
//   * one open request per person: a pending or approved request blocks a new one
//   * if they declined, you can ask again after 7 days, not sooner
//   * a withdrawn (cancelled) request does not count against you
//   * at most 10 requests waiting for answers at the same time, so nobody can spam people
//   * only the person asked can approve or decline; only the asker can withdraw; and
//     only a request that is still pending can be answered or withdrawn

export const MAX_PENDING_SENT = 10;
export const DECLINE_COOLDOWN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "CANCELLED";

export type PastRequest = {
  status: RequestStatus;
  respondedAt: Date | null;
  createdAt: Date;
};

export type RefusalReason =
  | "self"
  | "not_available"
  | "already_pending"
  | "already_approved"
  | "declined_recently"
  | "too_many_pending";

export type CreateDecision = { ok: true } | { ok: false; reason: RefusalReason };

export function canCreateRequest(input: {
  requesterId: string;
  targetId: string;
  targetExists: boolean;
  targetIsPublic: boolean;
  /** Earlier requests from this requester to this target. */
  past: PastRequest[];
  /** How many requests this requester has waiting for an answer, to anyone. */
  pendingSent: number;
  now: Date;
}): CreateDecision {
  if (input.requesterId === input.targetId) return { ok: false, reason: "self" };
  // A private or missing profile looks exactly like "not found".
  if (!input.targetExists || !input.targetIsPublic) return { ok: false, reason: "not_available" };
  if (input.past.some((r) => r.status === "PENDING")) return { ok: false, reason: "already_pending" };
  if (input.past.some((r) => r.status === "APPROVED")) return { ok: false, reason: "already_approved" };

  const declines = input.past
    .filter((r) => r.status === "DECLINED")
    .map((r) => (r.respondedAt ?? r.createdAt).getTime());
  if (declines.length > 0) {
    const latest = Math.max(...declines);
    if (input.now.getTime() - latest < DECLINE_COOLDOWN_DAYS * DAY_MS) {
      return { ok: false, reason: "declined_recently" };
    }
  }
  if (input.pendingSent >= MAX_PENDING_SENT) return { ok: false, reason: "too_many_pending" };
  return { ok: true };
}

export type RespondAction = "approve" | "decline" | "cancel";

export type RespondDecision =
  | { ok: true; next: "APPROVED" | "DECLINED" | "CANCELLED" }
  | { ok: false; reason: "not_found" | "not_pending" };

/**
 * `not_found` is used for anyone who is not part of the request, and for the wrong person
 * trying an action (the asker trying to approve their own request, say), so the answer
 * never confirms that a request exists.
 */
export function decideResponse(input: {
  userId: string;
  requesterId: string;
  targetId: string;
  status: RequestStatus;
  action: RespondAction;
}): RespondDecision {
  const allowed =
    input.action === "cancel" ? input.userId === input.requesterId : input.userId === input.targetId;
  if (!allowed) return { ok: false, reason: "not_found" };
  if (input.status !== "PENDING") return { ok: false, reason: "not_pending" };
  const next = input.action === "approve" ? "APPROVED" : input.action === "decline" ? "DECLINED" : "CANCELLED";
  return { ok: true, next };
}

/** The message shown to the person when a new request is refused. */
export function createRefusalMessage(reason: RefusalReason): string {
  switch (reason) {
    case "self":
      return "You cannot send a request to yourself.";
    case "not_available":
      return "This musician is not available for contact requests.";
    case "already_pending":
      return "You already have a request waiting for this musician.";
    case "already_approved":
      return "This musician already shared their contact details with you.";
    case "declined_recently":
      return `This musician declined your last request. You can ask again after ${DECLINE_COOLDOWN_DAYS} days.`;
    case "too_many_pending":
      return `You have ${MAX_PENDING_SENT} requests waiting for answers. Wait for replies or withdraw one first.`;
  }
}

export const REFUSAL_STATUS: Record<RefusalReason, number> = {
  self: 400,
  not_available: 404,
  already_pending: 409,
  already_approved: 409,
  declined_recently: 429,
  too_many_pending: 429,
};

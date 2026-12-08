import { prisma } from "@/lib/db/prisma";
import {
  canCreateRequest,
  decideResponse,
  type RefusalReason,
  type RequestStatus,
  type RespondAction,
} from "@/lib/contact/rules";
import type { CreateContactRequestInput } from "@/lib/validation/contact";

export type CreateResult =
  | { kind: "created"; id: string }
  | { kind: "refused"; reason: RefusalReason };

/**
 * Create a contact request. Everything runs in one transaction that first locks the
 * requester's own user row, so two quick clicks (or two tabs) cannot both pass the
 * "no open request" and "at most 10 waiting" checks. Only one row is locked here, so the
 * global lock order (user rows first, ascending id) cannot be broken.
 */
export async function createContactRequest(
  requesterId: string,
  input: CreateContactRequestInput,
  now: Date = new Date(),
): Promise<CreateResult> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "users" WHERE id = ${requesterId}::uuid FOR UPDATE`;

    const target = await tx.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true, profile: { select: { isPublic: true } } },
    });
    const past = await tx.contactRequest.findMany({
      where: { requesterId, targetId: input.targetUserId },
      select: { status: true, respondedAt: true, createdAt: true },
    });
    const pendingSent = await tx.contactRequest.count({
      where: { requesterId, status: "PENDING" },
    });

    const decision = canCreateRequest({
      requesterId,
      targetId: input.targetUserId,
      targetExists: target !== null,
      targetIsPublic: target?.profile?.isPublic ?? false,
      past,
      pendingSent,
      now,
    });
    if (!decision.ok) return { kind: "refused" as const, reason: decision.reason };

    const created = await tx.contactRequest.create({
      data: {
        requesterId,
        targetId: input.targetUserId,
        introduction: input.introduction,
        fromLocation: input.fromLocation,
        message: input.message,
      },
      select: { id: true },
    });
    return { kind: "created" as const, id: created.id };
  });
}

export type RespondResult =
  | { kind: "done"; status: RequestStatus; requesterId: string; targetId: string }
  | { kind: "not_found" }
  | { kind: "not_pending" };

/**
 * Approve, decline or withdraw a request. The request row is locked first so two answers
 * at once (approve in one tab, decline in another) cannot both win.
 * `sharedContact` is stored only for an approval; for anything else it is cleared.
 */
export async function respondToContactRequest(
  userId: string,
  requestId: string,
  action: RespondAction,
  sharedContact: string | null,
  now: Date = new Date(),
): Promise<RespondResult> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "contact_requests" WHERE id = ${requestId}::uuid FOR UPDATE`;
    const request = await tx.contactRequest.findUnique({
      where: { id: requestId },
      select: { requesterId: true, targetId: true, status: true },
    });
    if (!request) return { kind: "not_found" as const };

    const decision = decideResponse({
      userId,
      requesterId: request.requesterId,
      targetId: request.targetId,
      status: request.status,
      action,
    });
    if (!decision.ok) return { kind: decision.reason };

    await tx.contactRequest.update({
      where: { id: requestId },
      data: {
        status: decision.next,
        respondedAt: now,
        sharedContact: decision.next === "APPROVED" ? sharedContact : null,
      },
    });
    return {
      kind: "done" as const,
      status: decision.next,
      requesterId: request.requesterId,
      targetId: request.targetId,
    };
  });
}

export type ReceivedRequest = {
  id: string;
  requesterId: string;
  requesterName: string;
  /** True when the requester's profile is public, so a link to it will work. */
  requesterProfilePublic: boolean;
  introduction: string;
  fromLocation: string;
  message: string;
  status: RequestStatus;
  createdAt: Date;
  respondedAt: Date | null;
  /** What YOU chose to share when you approved. */
  sharedContact: string | null;
};

export type SentRequest = {
  id: string;
  targetId: string;
  targetName: string;
  introduction: string;
  fromLocation: string;
  message: string;
  status: RequestStatus;
  createdAt: Date;
  respondedAt: Date | null;
  /** Filled in ONLY when the request is approved. */
  sharedContact: string | null;
};

export type MyContactRequests = { received: ReceivedRequest[]; sent: SentRequest[] };

const LIST_LIMIT = 100;

export async function getMyContactRequests(userId: string): Promise<MyContactRequests> {
  const [received, sent] = await Promise.all([
    prisma.contactRequest.findMany({
      where: { targetId: userId },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
      select: {
        id: true,
        requesterId: true,
        introduction: true,
        fromLocation: true,
        message: true,
        status: true,
        createdAt: true,
        respondedAt: true,
        sharedContact: true,
        requester: { select: { name: true, profile: { select: { isPublic: true } } } },
      },
    }),
    prisma.contactRequest.findMany({
      where: { requesterId: userId },
      orderBy: { createdAt: "desc" },
      take: LIST_LIMIT,
      select: {
        id: true,
        targetId: true,
        introduction: true,
        fromLocation: true,
        message: true,
        status: true,
        createdAt: true,
        respondedAt: true,
        sharedContact: true,
        target: { select: { name: true } },
      },
    }),
  ]);

  return {
    received: received.map((r) => ({
      id: r.id,
      requesterId: r.requesterId,
      requesterName: r.requester.name,
      requesterProfilePublic: r.requester.profile?.isPublic ?? false,
      introduction: r.introduction,
      fromLocation: r.fromLocation,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt,
      sharedContact: r.status === "APPROVED" ? r.sharedContact : null,
    })),
    sent: sent.map((r) => ({
      id: r.id,
      targetId: r.targetId,
      targetName: r.target.name,
      introduction: r.introduction,
      fromLocation: r.fromLocation,
      message: r.message,
      status: r.status,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt,
      // The shared contact leaves the server only for an approved request.
      sharedContact: r.status === "APPROVED" ? r.sharedContact : null,
    })),
  };
}

export async function countPendingReceived(userId: string): Promise<number> {
  return prisma.contactRequest.count({ where: { targetId: userId, status: "PENDING" } });
}

export type RequestSummary = {
  id: string;
  status: RequestStatus;
  sharedContact: string | null;
};

/** The latest request from `viewerId` to `targetId`, for the button on a profile page. */
export async function getLatestRequestSummary(
  viewerId: string,
  targetId: string,
): Promise<RequestSummary | null> {
  const latest = await prisma.contactRequest.findFirst({
    where: { requesterId: viewerId, targetId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, sharedContact: true },
  });
  if (!latest) return null;
  return {
    id: latest.id,
    status: latest.status,
    sharedContact: latest.status === "APPROVED" ? latest.sharedContact : null,
  };
}

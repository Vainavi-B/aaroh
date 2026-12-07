import { requireUser } from "@/lib/auth/current-user";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { groupIdSchema } from "@/lib/validation/groups";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type GroupRouteContext = {
  params: Promise<{ id: string }>;
};

function notFoundResponse(requestId: string): Response {
  return jsonWithRequestId(
    { error: "Not found" },
    requestId,
    { status: 404 },
  );
}

export async function GET(
  request: NextRequest,
  { params }: GroupRouteContext,
) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await params;
  if (!groupIdSchema.safeParse(id).success) {
    requestLogger.info(
      { event: "group_not_found", userId: auth.user.id },
      "group_not_found",
    );
    return notFoundResponse(requestId);
  }

  const group = await prisma.group.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      timezone: true,
      dailyGoalMinutes: true,
      graceMinutes: true,
      visibility: true,
      currentStreak: true,
      longestStreak: true,
      lastCompletedDate: true,
      createdAt: true,
      ownerId: true,
      inviteCode: true,
      members: {
        where: {
          userId: auth.user.id,
          status: "ACTIVE",
        },
        take: 1,
        select: { role: true },
      },
    },
  });

  const membership = group?.members[0];
  if (
    !group ||
    (group.visibility === "PRIVATE" && membership === undefined)
  ) {
    requestLogger.info(
      { event: "group_not_found", userId: auth.user.id },
      "group_not_found",
    );
    return notFoundResponse(requestId);
  }

  const groupDetails = {
    id: group.id,
    name: group.name,
    timezone: group.timezone,
    dailyGoalMinutes: group.dailyGoalMinutes,
    graceMinutes: group.graceMinutes,
    visibility: group.visibility,
    currentStreak: group.currentStreak,
    longestStreak: group.longestStreak,
    lastCompletedDate: group.lastCompletedDate,
    createdAt: group.createdAt,
  };
  requestLogger.info(
    { event: "group_viewed", groupId: group.id, userId: auth.user.id },
    "group_viewed",
  );

  return jsonWithRequestId(
    {
      ...groupDetails,
      myRole: membership?.role ?? null,
      ...(group.ownerId === auth.user.id
        ? { inviteCode: group.inviteCode }
        : {}),
    },
    requestId,
  );
}

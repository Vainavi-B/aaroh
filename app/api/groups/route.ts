import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/current-user";
import { generateInviteCode } from "@/lib/groups/invite-code";
import {
  DEFAULT_GROUP_SETTINGS,
  MAX_ACTIVE_GROUPS,
  MAX_INVITE_CODE_ATTEMPTS,
} from "@/lib/groups/rules";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import {
  createGroupSchema,
  timezoneSchema,
} from "@/lib/validation/groups";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

function isUniqueConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function POST(request: NextRequest) {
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
    return jsonWithRequestId(
      { error: "Malformed JSON" },
      requestId,
      { status: 400 },
    );
  }

  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithRequestId(
      {
        error: "Invalid input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      requestId,
      { status: 400 },
    );
  }

  const timezone = timezoneSchema.safeParse(
    parsed.data.timezone ?? auth.user.timezone,
  );
  if (!timezone.success) {
    requestLogger.error(
      { event: "group_create_invalid_default_timezone", userId: auth.user.id },
      "group_create_invalid_default_timezone",
    );
    return jsonWithRequestId(
      { error: "Unable to create group" },
      requestId,
      { status: 500 },
    );
  }

  const groupData = {
    name: parsed.data.name,
    timezone: timezone.data,
    // Goal and grace are no longer group settings (fixed goal, personal grace);
    // the columns only hold their defaults.
    dailyGoalMinutes: DEFAULT_GROUP_SETTINGS.dailyGoalMinutes,
    graceMinutes: DEFAULT_GROUP_SETTINGS.graceMinutes,
    visibility: parsed.data.visibility ?? DEFAULT_GROUP_SETTINGS.visibility,
  };

  for (let attempt = 0; attempt < MAX_INVITE_CODE_ATTEMPTS; attempt += 1) {
    const inviteCode = generateInviteCode();

    try {
      const result = await prisma.$transaction(async (transaction) => {
        const lockedUsers = await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM users
          WHERE id = ${auth.user.id}::uuid
          FOR UPDATE
        `;

        if (lockedUsers.length === 0) {
          return { kind: "user_missing" as const };
        }

        const activeMembershipCount = await transaction.groupMember.count({
          where: {
            userId: auth.user.id,
            status: "ACTIVE",
          },
        });

        if (activeMembershipCount >= MAX_ACTIVE_GROUPS) {
          return { kind: "group_limit" as const };
        }

        const group = await transaction.group.create({
          data: {
            ...groupData,
            ownerId: auth.user.id,
            inviteCode,
          },
          select: {
            id: true,
            name: true,
            timezone: true,
            dailyGoalMinutes: true,
            graceMinutes: true,
            visibility: true,
            inviteCode: true,
            currentStreak: true,
            longestStreak: true,
            lastCompletedDate: true,
            createdAt: true,
          },
        });

        await transaction.groupMember.create({
          data: {
            groupId: group.id,
            userId: auth.user.id,
            role: "OWNER",
            status: "ACTIVE",
          },
        });

        await transaction.auditLog.create({
          data: {
            actorId: auth.user.id,
            groupId: group.id,
            action: "GROUP_CREATED",
          },
        });

        return { kind: "created" as const, group };
      });

      if (result.kind === "user_missing") {
        return jsonWithRequestId(
          { error: "Unauthorized" },
          requestId,
          { status: 401 },
        );
      }

      if (result.kind === "group_limit") {
        requestLogger.warn(
          { event: "group_create_limit_reached", userId: auth.user.id },
          "group_create_limit_reached",
        );
        return jsonWithRequestId(
          { error: "Active group limit reached", limit: MAX_ACTIVE_GROUPS },
          requestId,
          { status: 409 },
        );
      }

      requestLogger.info(
        {
          event: "group_created",
          groupId: result.group.id,
          userId: auth.user.id,
        },
        "group_created",
      );
      return jsonWithRequestId(
        { ...result.group, role: "OWNER" },
        requestId,
        { status: 201 },
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        if (attempt + 1 < MAX_INVITE_CODE_ATTEMPTS) {
          continue;
        }

        requestLogger.error(
          { event: "group_invite_code_retries_exhausted", userId: auth.user.id },
          "group_invite_code_retries_exhausted",
        );
        return jsonWithRequestId(
          { error: "Unable to create group" },
          requestId,
          { status: 500 },
        );
      }

      requestLogger.error(
        {
          event: "group_create_error",
          errorName: error instanceof Error ? error.name : "UnknownError",
          userId: auth.user.id,
        },
        "group_create_error",
      );
      throw error;
    }
  }

  throw new Error("Group creation exhausted its invite-code attempts.");
}

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const auth = await requireUser(request);
  if (auth.response) {
    return auth.response;
  }

  const memberships = await prisma.groupMember.findMany({
    where: {
      userId: auth.user.id,
      status: "ACTIVE",
    },
    orderBy: [
      { group: { createdAt: "desc" } },
      { groupId: "desc" },
    ],
    select: {
      role: true,
      group: {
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
        },
      },
    },
  });

  requestLogger.info(
    { event: "groups_listed", userId: auth.user.id, count: memberships.length },
    "groups_listed",
  );
  return jsonWithRequestId(
    {
      groups: memberships.map(({ group, role }) => ({ ...group, role })),
    },
    requestId,
  );
}

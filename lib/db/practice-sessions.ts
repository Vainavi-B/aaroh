import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  MAX_SESSION_SECONDS,
  computeDurationSeconds,
  decideStop,
  isTooOld,
  nextState,
  qualifies,
  type SessionState,
} from "@/lib/practice/session-state";
import { practiceDateFor } from "@/lib/practice/practice-date";
import {
  POINTS_PER_QUALIFYING_DAY,
  applyPractice,
  awardKey,
  dateOnly,
  soloAwardKey,
} from "@/lib/practice/progress";
import { sanitizeMicSummary, type MicSummary } from "@/lib/practice/mic-summary";
import { DAILY_GOAL_MINUTES } from "@/lib/practice/goals";
import { firstOpenDate } from "@/lib/streaks/dates";

type Tx = Prisma.TransactionClient;

export type SessionView = {
  id: string;
  state: SessionState;
  startedAt: Date | null;
  stoppedAt: Date | null;
  expiresAt: Date | null;
  durationSeconds: number | null;
};

const sessionSelect = {
  id: true,
  state: true,
  startedAt: true,
  stoppedAt: true,
  expiresAt: true,
  durationSeconds: true,
} as const;

/**
 * Serialises everything one user does to their sessions and progress.
 * (Same pattern as the group code: lock the user row, then work.)
 */
async function lockUser(tx: Tx, userId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM "users"
    WHERE id = ${userId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

async function expire(tx: Tx, sessionId: string): Promise<SessionView> {
  const next = nextState("RUNNING", "EXPIRE");
  if (!next) throw new Error("RUNNING -> EXPIRE must be a legal transition.");
  return tx.practiceSession.update({
    where: { id: sessionId },
    data: { state: next, durationSeconds: 0 },
    select: sessionSelect,
  });
}

// ---------------------------------------------------------------- start

export type StartSessionResult =
  | { kind: "user_missing" }
  | { kind: "started"; session: SessionView }
  | { kind: "replayed"; session: SessionView }
  | { kind: "already_running"; session: SessionView };

export async function startSession(
  userId: string,
  clientKey: string,
): Promise<StartSessionResult> {
  // Namespaced by user so one person's key can never collide with another's.
  const idempotencyKey = `${userId}:${clientKey}`;

  return prisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) {
      return { kind: "user_missing" };
    }
    const now = new Date();

    // A retry of the same request returns the original result.
    const replay = await tx.practiceSession.findUnique({
      where: { idempotencyKey },
      select: sessionSelect,
    });
    if (replay) {
      return { kind: "replayed", session: replay };
    }

    // At most one RUNNING session per user (so sessions never overlap).
    const running = await tx.practiceSession.findFirst({
      where: { userId, state: "RUNNING" },
      select: sessionSelect,
    });
    if (running) {
      if (running.startedAt && isTooOld(running.startedAt, now)) {
        await expire(tx, running.id); // abandoned: clear it and carry on
      } else {
        return { kind: "already_running", session: running };
      }
    }

    const state = nextState("CREATED", "START");
    if (!state) throw new Error("CREATED -> START must be a legal transition.");

    const session = await tx.practiceSession.create({
      data: {
        userId,
        state,
        startedAt: now, // the SERVER is the time authority
        expiresAt: new Date(now.getTime() + MAX_SESSION_SECONDS * 1000),
        idempotencyKey,
      },
      select: sessionSelect,
    });
    return { kind: "started", session };
  });
}

// ---------------------------------------------------------------- stop

export type GroupProgressView = {
  groupId: string;
  practiceDate: string;
  totalSeconds: number;
  goalMet: boolean;
  pointsAwarded: boolean;
};

export type SoloProgressView = {
  practiceDate: string;
  totalSeconds: number;
  goalMet: boolean;
  pointsAwarded: boolean;
};

const toDateString = (value: Date) => value.toISOString().slice(0, 10);

export type StopSessionResult =
  | { kind: "user_missing" | "not_found" | "illegal" }
  | { kind: "already_stopped"; session: SessionView }
  | { kind: "expired"; session: SessionView }
  | {
      kind: "stopped";
      session: SessionView;
      countsTowardStreak: boolean;
      progress: GroupProgressView[];
      solo: SoloProgressView | null;
    };

export async function stopSession(
  userId: string,
  sessionId: string,
  micSummary?: MicSummary,
): Promise<StopSessionResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) {
      return { kind: "user_missing" };
    }
    const now = new Date();

    // Filtering by userId means someone else's session looks like "not found".
    const found = await tx.practiceSession.findFirst({
      where: { id: sessionId, userId },
      select: sessionSelect,
    });
    if (!found) {
      return { kind: "not_found" };
    }

    const decision = decideStop(found.state, found.startedAt ?? now, now);

    if (decision.kind === "already_stopped") {
      return { kind: "already_stopped", session: found };
    }
    if (decision.kind === "illegal") {
      return { kind: "illegal" };
    }
    if (decision.kind === "expired") {
      const session =
        found.state === "RUNNING" ? await expire(tx, found.id) : found;
      return { kind: "expired", session };
    }

    // decision.kind === "stop"
    const next = nextState("RUNNING", "STOP");
    if (!next) throw new Error("RUNNING -> STOP must be a legal transition.");
    const durationSeconds = decision.durationSeconds;
    const safeMic = sanitizeMicSummary(micSummary, durationSeconds);

    const session = await tx.practiceSession.update({
      where: { id: found.id },
      data: {
        state: next,
        stoppedAt: now,
        durationSeconds,
        micSummary: safeMic ?? undefined,
      },
      select: sessionSelect,
    });

    const counts = qualifies(durationSeconds);
    const progress: GroupProgressView[] = [];
    let solo: SoloProgressView | null = null;

    if (counts) {
      // The grace window and time zone for the SOLO streak are the person's own.
      // (The user row is already locked above, so these reads cannot race.)
      const person = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { graceMinutes: true, timezone: true, soloLastClosedDate: true },
      });

      // One practice counts toward EVERY group the user is an active member of.
      const memberships = await tx.groupMember.findMany({
        where: { userId, status: "ACTIVE" },
        select: {
          groupId: true,
          group: { select: { timezone: true, lastClosedDate: true } },
        },
      });

      for (const membership of memberships) {
        const { groupId, group } = membership;
        // The day is worked out with THIS person's grace, in the group's time
        // zone, and can never land on a day the group has already closed.
        const practiceDate = firstOpenDate(
          practiceDateFor(now, group.timezone, person.graceMinutes),
          group.lastClosedDate ? toDateString(group.lastClosedDate) : null,
        );
        const dayKey = {
          groupId_userId_practiceDate: {
            groupId,
            userId,
            practiceDate: dateOnly(practiceDate),
          },
        };

        const existing = await tx.dailyProgress.findUnique({
          where: dayKey,
          select: { totalSeconds: true, goalMet: true },
        });
        const update = applyPractice(
          existing?.totalSeconds ?? 0,
          existing?.goalMet ?? false,
          durationSeconds,
          DAILY_GOAL_MINUTES,
        );

        await tx.dailyProgress.upsert({
          where: dayKey,
          create: {
            groupId,
            userId,
            practiceDate: dateOnly(practiceDate),
            totalSeconds: update.totalSeconds,
            goalMet: update.goalMet,
            qualifiedAt: update.goalMet ? now : null,
          },
          update: {
            totalSeconds: update.totalSeconds,
            goalMet: update.goalMet,
            ...(update.newlyMet ? { qualifiedAt: now } : {}),
          },
        });

        if (update.newlyMet) {
          // The unique idempotency key makes a second award impossible.
          await tx.pointsFreezeLedger.createMany({
            data: [
              {
                userId,
                groupId,
                balanceType: "POINTS",
                entryType: "PRACTICE_AWARD",
                amount: POINTS_PER_QUALIFYING_DAY,
                idempotencyKey: awardKey(userId, groupId, practiceDate),
              },
            ],
            skipDuplicates: true,
          });
        }

        progress.push({
          groupId,
          practiceDate,
          totalSeconds: update.totalSeconds,
          goalMet: update.goalMet,
          pointsAwarded: update.newlyMet,
        });
      }

      // The SOLO streak: every practice counts, group or no group. A solo goal day
      // earns the same 10 points once, so someone with no group can still earn
      // and buy a freeze. The cap of 3 freezes stops hoarding.
      const soloDate = firstOpenDate(
        practiceDateFor(now, person.timezone, person.graceMinutes),
        person.soloLastClosedDate ? toDateString(person.soloLastClosedDate) : null,
      );
      const soloKey = {
        userId_practiceDate: { userId, practiceDate: dateOnly(soloDate) },
      };
      const soloExisting = await tx.soloProgress.findUnique({
        where: soloKey,
        select: { totalSeconds: true, goalMet: true },
      });
      const soloUpdate = applyPractice(
        soloExisting?.totalSeconds ?? 0,
        soloExisting?.goalMet ?? false,
        durationSeconds,
        DAILY_GOAL_MINUTES,
      );
      await tx.soloProgress.upsert({
        where: soloKey,
        create: {
          userId,
          practiceDate: dateOnly(soloDate),
          totalSeconds: soloUpdate.totalSeconds,
          goalMet: soloUpdate.goalMet,
          qualifiedAt: soloUpdate.goalMet ? now : null,
        },
        update: {
          totalSeconds: soloUpdate.totalSeconds,
          goalMet: soloUpdate.goalMet,
          ...(soloUpdate.newlyMet ? { qualifiedAt: now } : {}),
        },
      });
      if (soloUpdate.newlyMet) {
        // The unique idempotency key makes a second award impossible.
        await tx.pointsFreezeLedger.createMany({
          data: [
            {
              userId,
              groupId: null,
              balanceType: "POINTS",
              entryType: "PRACTICE_AWARD",
              amount: POINTS_PER_QUALIFYING_DAY,
              idempotencyKey: soloAwardKey(userId, soloDate),
            },
          ],
          skipDuplicates: true,
        });
      }
      solo = {
        practiceDate: soloDate,
        totalSeconds: soloUpdate.totalSeconds,
        goalMet: soloUpdate.goalMet,
        pointsAwarded: soloUpdate.newlyMet,
      };
    }

    return { kind: "stopped", session, countsTowardStreak: counts, progress, solo };
  });
}

// ---------------------------------------------------------------- current

export type CurrentSessionResult =
  | { kind: "user_missing" }
  | { kind: "none"; serverTime: Date }
  | {
      kind: "running";
      session: SessionView;
      elapsedSeconds: number;
      serverTime: Date;
    };

export async function getCurrentSession(
  userId: string,
): Promise<CurrentSessionResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockUser(tx, userId))) {
      return { kind: "user_missing" };
    }
    const now = new Date();

    const running = await tx.practiceSession.findFirst({
      where: { userId, state: "RUNNING" },
      select: sessionSelect,
    });
    if (!running || !running.startedAt) {
      return { kind: "none", serverTime: now };
    }
    if (isTooOld(running.startedAt, now)) {
      await expire(tx, running.id);
      return { kind: "none", serverTime: now };
    }

    // Elapsed time is ALWAYS now - startedAt, never a counter in the browser.
    return {
      kind: "running",
      session: running,
      elapsedSeconds: computeDurationSeconds(running.startedAt, now),
      serverTime: now,
    };
  });
}

// ---------------------------------------------------------------- reaper

/**
 * Marks every abandoned RUNNING session as EXPIRED (counts as 0 seconds).
 * Safe to run any number of times; the day-close job will call it too.
 * Uses the (state, expiresAt) index.
 */
export async function expireStaleSessions(now: Date = new Date()): Promise<number> {
  const next = nextState("RUNNING", "EXPIRE");
  if (!next) throw new Error("RUNNING -> EXPIRE must be a legal transition.");
  const result = await prisma.practiceSession.updateMany({
    where: { state: "RUNNING", expiresAt: { lte: now } },
    data: { state: next, durationSeconds: 0 },
  });
  return result.count;
}

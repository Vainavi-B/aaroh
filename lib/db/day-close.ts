import { prisma } from "@/lib/db/prisma";
import { expireStaleSessions } from "@/lib/db/practice-sessions";
import { DAILY_GOAL_SECONDS } from "@/lib/practice/goals";
import { dateOnly } from "@/lib/practice/progress";
import {
  addDays,
  dateRange,
  latestClosableDate,
  localDateOf,
  longestGrace,
} from "@/lib/streaks/dates";
import { evaluateDay, type MemberDayInput } from "@/lib/streaks/engine";
import { closeSoloDays } from "@/lib/db/solo-day-close";

/** A group not closed for a long time is caught up at most this many days. */
export const MAX_CATCH_UP_DAYS = 31;

const toDateString = (value: Date) => value.toISOString().slice(0, 10);

export type CloseGroupResult = {
  groupId: string;
  closedDates: string[];
  streakBreaks: number;
  freezesSpent: number;
};

/**
 * Closes every finished-but-unclosed day for ONE group, in one transaction.
 *
 * Lock order (docs/DECISIONS.md): user rows first, in ascending id order, then
 * the group row. Joins, leaves and practice stops lock a single user and then
 * the group, so no two transactions can ever wait on each other in a circle.
 *
 * Safe to run any number of times: the group remembers lastClosedDate, and
 * freezes carry unique ledger keys.
 */
export async function closeGroupDays(
  groupId: string,
  now: Date,
): Promise<CloseGroupResult> {
  return prisma.$transaction(
    async (tx) => {
      // 1. Snapshot who is in the group (no lock yet) and lock those users.
      const snapshot = await tx.groupMember.findMany({
        where: { groupId, status: "ACTIVE" },
        select: { userId: true },
      });
      const userIds = snapshot.map((row) => row.userId).sort();
      for (const userId of userIds) {
        await tx.$queryRaw`
          SELECT id FROM "users" WHERE id = ${userId}::uuid FOR UPDATE
        `;
      }

      // 2. Lock the group and read its settings.
      const groups = await tx.$queryRaw<
        Array<{
          id: string;
          owner_id: string;
          timezone: string;
          current_streak: number;
          longest_streak: number;
          last_closed_date: Date | null;
          created_at: Date;
        }>
      >`
        SELECT id, owner_id, timezone,
               current_streak, longest_streak, last_closed_date, created_at
        FROM "groups"
        WHERE id = ${groupId}::uuid
        FOR UPDATE
      `;
      const group = groups[0];
      const empty: CloseGroupResult = {
        groupId,
        closedDates: [],
        streakBreaks: 0,
        freezesSpent: 0,
      };
      if (!group) return empty;

      // 3. Which dates are finished and not yet closed?
      // Grace is personal now, so a day is only finished once EVERY member's
      // grace window for it is over: use the longest grace in the group.
      const graces = await tx.user.findMany({
        where: { id: { in: userIds } },
        select: { graceMinutes: true },
      });
      const closable = latestClosableDate(
        now,
        group.timezone,
        longestGrace(graces.map((row) => row.graceMinutes)),
      );
      const lastClosed = group.last_closed_date
        ? toDateString(group.last_closed_date)
        : null;
      if (lastClosed !== null && lastClosed >= closable) return empty;

      let start = lastClosed
        ? addDays(lastClosed, 1)
        : localDateOf(group.created_at, group.timezone);
      const earliest = addDays(closable, -(MAX_CATCH_UP_DAYS - 1));
      if (start < earliest) start = earliest;
      const dates = dateRange(start, closable);
      if (dates.length === 0) return empty;

      // 4. Members still active now, who we hold locks for.
      const locked = new Set(userIds);
      const members = (
        await tx.groupMember.findMany({
          where: { groupId, status: "ACTIVE" },
          select: {
            userId: true,
            joinedAt: true,
            currentStreak: true,
            longestStreak: true,
          },
        })
      ).filter((member) => locked.has(member.userId));

      const memberIds = members.map((member) => member.userId);
      const freezeRows = await tx.pointsFreezeLedger.groupBy({
        by: ["userId"],
        where: { userId: { in: memberIds }, balanceType: "FREEZES" },
        _sum: { amount: true },
      });
      const state = new Map(
        members.map((member) => [
          member.userId,
          {
            joinedLocalDate: localDateOf(member.joinedAt, group.timezone),
            currentStreak: member.currentStreak,
            longestStreak: member.longestStreak,
            freezes:
              freezeRows.find((row) => row.userId === member.userId)?._sum.amount ?? 0,
          },
        ]),
      );

      let groupStreak = {
        currentStreak: group.current_streak,
        longestStreak: group.longest_streak,
      };
      let lastCompleted: string | null = null;
      let streakBreaks = 0;
      let freezesSpent = 0;
      const goalSeconds = DAILY_GOAL_SECONDS;

      // 5. Replay each missing day in order.
      for (const date of dates) {
        const progressRows = await tx.dailyProgress.findMany({
          where: { groupId, practiceDate: dateOnly(date), userId: { in: memberIds } },
          select: { userId: true, totalSeconds: true, goalMet: true, freezeUsed: true },
        });

        const inputs: MemberDayInput[] = memberIds.map((userId) => {
          const person = state.get(userId)!;
          const progress = progressRows.find((row) => row.userId === userId);
          return {
            userId,
            joinedLocalDate: person.joinedLocalDate,
            qualified: !!progress && (progress.goalMet || progress.totalSeconds >= goalSeconds),
            alreadyFrozen: progress?.freezeUsed ?? false,
            freezesAvailable: person.freezes,
            currentStreak: person.currentStreak,
            longestStreak: person.longestStreak,
          };
        });

        const result = evaluateDay(date, inputs, groupStreak);

        for (const member of result.members) {
          const person = state.get(member.userId)!;
          person.currentStreak = member.currentStreak;
          person.longestStreak = member.longestStreak;

          if (member.spendFreeze) {
            person.freezes -= 1;
            freezesSpent += 1;
            await tx.dailyProgress.upsert({
              where: {
                groupId_userId_practiceDate: {
                  groupId,
                  userId: member.userId,
                  practiceDate: dateOnly(date),
                },
              },
              create: {
                groupId,
                userId: member.userId,
                practiceDate: dateOnly(date),
                freezeUsed: true,
              },
              update: { freezeUsed: true },
            });
            await tx.pointsFreezeLedger.createMany({
              data: [
                {
                  userId: member.userId,
                  groupId,
                  balanceType: "FREEZES",
                  entryType: "FREEZE_APPLY",
                  amount: -1,
                  idempotencyKey: `freeze:${member.userId}:${groupId}:${date}`,
                },
              ],
              skipDuplicates: true,
            });
            await tx.auditLog.create({
              data: {
                actorId: member.userId,
                groupId,
                targetUserId: member.userId,
                action: "FREEZE_USED",
                metadata: { practiceDate: date },
              },
            });
          }

          if (member.streakBroken) {
            streakBreaks += 1;
            await tx.auditLog.create({
              data: {
                actorId: group.owner_id, // a system action; the owner id is a stable actor
                groupId,
                targetUserId: member.userId,
                action: "STREAK_BROKEN",
                metadata: { practiceDate: date },
              },
            });
          }

          if (member.outcome === "QUALIFIED") {
            await tx.groupMember.update({
              where: { groupId_userId: { groupId, userId: member.userId } },
              data: { lastQualifiedDate: dateOnly(date) },
            });
          }
        }

        groupStreak = {
          currentStreak: result.currentStreak,
          longestStreak: result.longestStreak,
        };
        if (result.groupOutcome === "INCREMENT") lastCompleted = date;
      }

      // 6. Save the final state once.
      for (const [userId, person] of state) {
        await tx.groupMember.update({
          where: { groupId_userId: { groupId, userId } },
          data: {
            currentStreak: person.currentStreak,
            longestStreak: person.longestStreak,
          },
        });
      }
      await tx.group.update({
        where: { id: groupId },
        data: {
          currentStreak: groupStreak.currentStreak,
          longestStreak: groupStreak.longestStreak,
          lastClosedDate: dateOnly(dates[dates.length - 1]),
          ...(lastCompleted ? { lastCompletedDate: dateOnly(lastCompleted) } : {}),
        },
      });

      return { groupId, closedDates: dates, streakBreaks, freezesSpent };
    },
    { timeout: 20_000 },
  );
}

export type DayCloseSummary = {
  expiredSessions: number;
  groupsChecked: number;
  groupsClosed: number;
  daysClosed: number;
  streakBreaks: number;
  freezesSpent: number;
  failedGroups: string[];
  soloUsersClosed: number;
  soloDaysClosed: number;
  soloStreakBreaks: number;
  soloFreezesSpent: number;
  failedSoloUsers: string[];
};

/** The whole nightly job: expire stale sessions, then close each group in turn. */
export async function runDayClose(now: Date = new Date()): Promise<DayCloseSummary> {
  const summary: DayCloseSummary = {
    expiredSessions: await expireStaleSessions(now),
    groupsChecked: 0,
    groupsClosed: 0,
    daysClosed: 0,
    streakBreaks: 0,
    freezesSpent: 0,
    failedGroups: [],
    soloUsersClosed: 0,
    soloDaysClosed: 0,
    soloStreakBreaks: 0,
    soloFreezesSpent: 0,
    failedSoloUsers: [],
  };

  // Page through groups so memory stays flat however many groups exist.
  let cursor: string | undefined;
  for (;;) {
    const page = await prisma.group.findMany({
      select: { id: true },
      orderBy: { id: "asc" },
      take: 100,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (page.length === 0) break;
    cursor = page[page.length - 1].id;

    for (const { id } of page) {
      summary.groupsChecked += 1;
      try {
        const result = await closeGroupDays(id, now);
        if (result.closedDates.length > 0) {
          summary.groupsClosed += 1;
          summary.daysClosed += result.closedDates.length;
          summary.streakBreaks += result.streakBreaks;
          summary.freezesSpent += result.freezesSpent;
        }
      } catch {
        // One broken group must not stop the others; the next run retries it.
        summary.failedGroups.push(id);
      }
    }
  }

  // Then the solo streaks: everyone who has ever practised, in pages.
  let userCursor: string | undefined;
  for (;;) {
    const page = await prisma.user.findMany({
      where: { OR: [{ soloCurrentStreak: { gt: 0 } }, { soloProgress: { some: {} } }] },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 100,
      ...(userCursor ? { skip: 1, cursor: { id: userCursor } } : {}),
    });
    if (page.length === 0) break;
    userCursor = page[page.length - 1].id;

    for (const { id } of page) {
      try {
        const result = await closeSoloDays(id, now);
        if (result.closedDates.length > 0) {
          summary.soloUsersClosed += 1;
          summary.soloDaysClosed += result.closedDates.length;
          summary.soloStreakBreaks += result.streakBreaks;
          summary.soloFreezesSpent += result.freezesSpent;
        }
      } catch {
        // One broken user must not stop the others; the next run retries.
        summary.failedSoloUsers.push(id);
      }
    }
  }
  return summary;
}

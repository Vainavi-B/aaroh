import { prisma } from "@/lib/db/prisma";
import { expireStaleSessions } from "@/lib/db/practice-sessions";
import { dateOnly } from "@/lib/practice/progress";
import {
  addDays,
  dateRange,
  latestClosableDate,
  localDateOf,
} from "@/lib/streaks/dates";
import { evaluateDay, type MemberDayInput } from "@/lib/streaks/engine";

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
          grace_minutes: number;
          daily_goal_minutes: number;
          current_streak: number;
          longest_streak: number;
          last_closed_date: Date | null;
          created_at: Date;
        }>
      >`
        SELECT id, owner_id, timezone, grace_minutes, daily_goal_minutes,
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
      const closable = latestClosableDate(now, group.timezone, group.grace_minutes);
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
      const goalSeconds = group.daily_goal_minutes * 60;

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
  return summary;
}

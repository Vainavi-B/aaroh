import { prisma } from "@/lib/db/prisma";
import { readBalances } from "@/lib/db/wallet";
import { DAILY_GOAL_SECONDS } from "@/lib/practice/goals";
import { dateOnly } from "@/lib/practice/progress";
import {
  addDays,
  dateRange,
  latestClosableDate,
} from "@/lib/streaks/dates";
import { evaluateSoloDay } from "@/lib/streaks/engine";

/** A user not closed for a long time is caught up at most this many days. */
const MAX_SOLO_CATCH_UP_DAYS = 31;

const toDateString = (value: Date) => value.toISOString().slice(0, 10);

export type CloseSoloResult = {
  userId: string;
  closedDates: string[];
  streakBreaks: number;
  freezesSpent: number;
};

/**
 * Closes every finished-but-unclosed day of ONE person's solo streak.
 *
 * It uses the same member rules as a group day (qualified, frozen with a freeze,
 * or missed) through evaluateSoloDay. It locks only this user's row, the same
 * first lock that group closing and practice stops take, so it can never wait
 * on another transaction in a circle. Freezes are read after the lock, so a
 * group close and a solo close cannot spend the same freeze twice.
 *
 * Safe to run any number of times: the user remembers soloLastClosedDate and
 * each freeze ledger row has a unique key.
 */
export async function closeSoloDays(
  userId: string,
  now: Date,
): Promise<CloseSoloResult> {
  const empty: CloseSoloResult = {
    userId,
    closedDates: [],
    streakBreaks: 0,
    freezesSpent: 0,
  };

  return prisma.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "users" WHERE id = ${userId}::uuid FOR UPDATE
      `;
      if (locked.length === 0) return empty;

      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          timezone: true,
          graceMinutes: true,
          soloCurrentStreak: true,
          soloLongestStreak: true,
          soloLastClosedDate: true,
        },
      });

      const closable = latestClosableDate(now, user.timezone, user.graceMinutes);
      const lastClosed = user.soloLastClosedDate
        ? toDateString(user.soloLastClosedDate)
        : null;
      if (lastClosed !== null && lastClosed >= closable) return empty;

      let start: string;
      if (lastClosed !== null) {
        start = addDays(lastClosed, 1);
      } else {
        // Never closed before: begin at the first day they ever practised.
        const first = await tx.soloProgress.findFirst({
          where: { userId },
          orderBy: { practiceDate: "asc" },
          select: { practiceDate: true },
        });
        if (!first) return empty;
        start = toDateString(first.practiceDate);
      }
      const earliest = addDays(closable, -(MAX_SOLO_CATCH_UP_DAYS - 1));
      if (start < earliest) start = earliest;
      const dates = dateRange(start, closable);
      if (dates.length === 0) return empty;

      const rows = await tx.soloProgress.findMany({
        where: {
          userId,
          practiceDate: { gte: dateOnly(dates[0]), lte: dateOnly(dates[dates.length - 1]) },
        },
        select: { practiceDate: true, totalSeconds: true, goalMet: true, freezeUsed: true },
      });
      const byDate = new Map(rows.map((row) => [toDateString(row.practiceDate), row]));

      let freezes = (await readBalances(tx, userId)).freezes;
      let streak = user.soloCurrentStreak;
      let longest = user.soloLongestStreak;
      let streakBreaks = 0;
      let freezesSpent = 0;

      for (const date of dates) {
        const row = byDate.get(date);
        const result = evaluateSoloDay(date, {
          qualified: !!row && (row.goalMet || row.totalSeconds >= DAILY_GOAL_SECONDS),
          alreadyFrozen: row?.freezeUsed ?? false,
          freezesAvailable: freezes,
          currentStreak: streak,
          longestStreak: longest,
        });
        streak = result.currentStreak;
        longest = result.longestStreak;

        if (result.spendFreeze) {
          freezes -= 1;
          freezesSpent += 1;
          await tx.soloProgress.upsert({
            where: { userId_practiceDate: { userId, practiceDate: dateOnly(date) } },
            create: { userId, practiceDate: dateOnly(date), freezeUsed: true },
            update: { freezeUsed: true },
          });
          await tx.pointsFreezeLedger.createMany({
            data: [
              {
                userId,
                groupId: null,
                balanceType: "FREEZES",
                entryType: "FREEZE_APPLY",
                amount: -1,
                idempotencyKey: `freeze-solo:${userId}:${date}`,
              },
            ],
            skipDuplicates: true,
          });
        }
        if (result.streakBroken) streakBreaks += 1;
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          soloCurrentStreak: streak,
          soloLongestStreak: longest,
          soloLastClosedDate: dateOnly(dates[dates.length - 1]),
        },
      });

      return { userId, closedDates: dates, streakBreaks, freezesSpent };
    },
    { timeout: 20_000 },
  );
}

import { prisma } from "@/lib/db/prisma";
import { DAILY_GOAL_MINUTES } from "@/lib/practice/goals";
import { practiceDateFor } from "@/lib/practice/practice-date";
import { dateOnly } from "@/lib/practice/progress";
import { firstOpenDate } from "@/lib/streaks/dates";

export type TodayResult =
  | { kind: "not_found" }
  | {
      kind: "today";
      practiceDate: string;
      goalMinutes: number;
      members: Array<{
        userId: string;
        name: string;
        role: "OWNER" | "MEMBER";
        totalSeconds: number;
        goalMet: boolean;
        freezeUsed: boolean;
      }>;
    };

const toDateString = (value: Date) => value.toISOString().slice(0, 10);

/**
 * Who in the group has practised "today". Read-only.
 *
 * Grace is personal, so each member's "today" is worked out with their own
 * grace window (exactly as practice stops do), in the group's time zone.
 */
export async function getGroupToday(
  userId: string,
  groupId: string,
  now: Date = new Date(),
): Promise<TodayResult> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      timezone: true,
      lastClosedDate: true,
      members: {
        where: { status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        select: {
          userId: true,
          role: true,
          user: { select: { name: true, graceMinutes: true } },
        },
      },
    },
  });
  if (!group || !group.members.some((m) => m.userId === userId)) {
    return { kind: "not_found" }; // outsiders learn nothing
  }

  const lastClosed = group.lastClosedDate ? toDateString(group.lastClosedDate) : null;
  const dated = group.members.map((m) => ({
    member: m,
    date: firstOpenDate(
      practiceDateFor(now, group.timezone, m.user.graceMinutes),
      lastClosed,
    ),
  }));
  const dates = [...new Set(dated.map((entry) => entry.date))];

  const rows = await prisma.dailyProgress.findMany({
    where: { groupId, practiceDate: { in: dates.map(dateOnly) } },
    select: {
      userId: true,
      practiceDate: true,
      totalSeconds: true,
      goalMet: true,
      freezeUsed: true,
    },
  });
  const byKey = new Map(
    rows.map((row) => [`${row.userId}|${toDateString(row.practiceDate)}`, row]),
  );

  const mine = dated.find((entry) => entry.member.userId === userId);

  return {
    kind: "today",
    practiceDate: mine?.date ?? dates[0],
    goalMinutes: DAILY_GOAL_MINUTES,
    members: dated.map(({ member, date }) => {
      const row = byKey.get(`${member.userId}|${date}`);
      return {
        userId: member.userId,
        name: member.user.name,
        role: member.role,
        totalSeconds: row?.totalSeconds ?? 0,
        goalMet: row?.goalMet ?? false,
        freezeUsed: row?.freezeUsed ?? false,
      };
    }),
  };
}

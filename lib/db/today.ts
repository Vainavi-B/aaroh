import { prisma } from "@/lib/db/prisma";
import { practiceDateFor } from "@/lib/practice/practice-date";
import { dateOnly } from "@/lib/practice/progress";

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

/** Who in the group has practised on the group's CURRENT practice date. Read-only. */
export async function getGroupToday(
  userId: string,
  groupId: string,
  now: Date = new Date(),
): Promise<TodayResult> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      timezone: true,
      graceMinutes: true,
      dailyGoalMinutes: true,
      members: {
        where: { status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        select: { userId: true, role: true, user: { select: { name: true } } },
      },
    },
  });
  if (!group || !group.members.some((m) => m.userId === userId)) {
    return { kind: "not_found" }; // outsiders learn nothing
  }

  const practiceDate = practiceDateFor(now, group.timezone, group.graceMinutes);
  const rows = await prisma.dailyProgress.findMany({
    where: { groupId, practiceDate: dateOnly(practiceDate) },
    select: { userId: true, totalSeconds: true, goalMet: true, freezeUsed: true },
  });
  const byUser = new Map(rows.map((r) => [r.userId, r]));

  return {
    kind: "today",
    practiceDate,
    goalMinutes: group.dailyGoalMinutes,
    members: group.members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      role: m.role,
      totalSeconds: byUser.get(m.userId)?.totalSeconds ?? 0,
      goalMet: byUser.get(m.userId)?.goalMet ?? false,
      freezeUsed: byUser.get(m.userId)?.freezeUsed ?? false,
    })),
  };
}

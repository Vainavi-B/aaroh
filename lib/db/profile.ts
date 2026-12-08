import { getLatestRequestSummary, type RequestSummary } from "@/lib/db/contact-requests";
import { prisma } from "@/lib/db/prisma";
import { readBalances } from "@/lib/db/wallet";
import { MIN_QUALIFYING_SECONDS } from "@/lib/practice/session-state";
import { practiceDateFor } from "@/lib/practice/practice-date";
import { dateOnly } from "@/lib/practice/progress";
import { firstOpenDate } from "@/lib/streaks/dates";
import { blankToNull, normalizeTags } from "@/lib/profile/tags";
import type { UpdateProfileInput } from "@/lib/validation/profile";

export type MyProfile = {
  name: string;
  email: string;
  locality: string;
  instruments: string[];
  genres: string[];
  experienceYears: number | null;
  bio: string;
  openToTeaching: boolean;
  isPublic: boolean;
  graceMinutes: number;
};

export async function getMyProfile(userId: string): Promise<MyProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      graceMinutes: true,
      profile: {
        select: {
          locality: true,
          instruments: true,
          genres: true,
          experienceYears: true,
          bio: true,
          openToTeaching: true,
          isPublic: true,
        },
      },
    },
  });
  if (!user) return null;
  return {
    name: user.name,
    email: user.email,
    locality: user.profile?.locality ?? "",
    instruments: user.profile?.instruments ?? [],
    genres: user.profile?.genres ?? [],
    experienceYears: user.profile?.experienceYears ?? null,
    bio: user.profile?.bio ?? "",
    openToTeaching: user.profile?.openToTeaching ?? false,
    isPublic: user.profile?.isPublic ?? false,
    graceMinutes: user.graceMinutes,
  };
}

/** Name lives on the user row, everything else on the profile row; one transaction. */
export async function saveMyProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<void> {
  const values = {
    locality: blankToNull(input.locality),
    instruments: normalizeTags(input.instruments),
    genres: normalizeTags(input.genres),
    experienceYears: input.experienceYears,
    bio: blankToNull(input.bio),
    openToTeaching: input.openToTeaching,
    isPublic: input.isPublic,
  };
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { name: input.name, graceMinutes: input.graceMinutes },
    }),
    prisma.userProfile.upsert({
      where: { userId },
      create: { userId, ...values },
      update: values,
    }),
  ]);
}

export type Overview = {
  stats: {
    sessions: number;
    practiceSeconds: number;
    goalDays: number;
    bestCurrentStreak: number;
    bestEverStreak: number;
  };
  groups: Array<{
    id: string;
    name: string;
    role: "OWNER" | "MEMBER";
    myCurrentStreak: number;
    myLongestStreak: number;
    groupStreak: number;
  }>;
  wallet: { points: number; freezes: number };
  solo: {
    currentStreak: number;
    longestStreak: number;
    today: { practiceDate: string; totalSeconds: number; goalMet: boolean };
  };
};

export async function getOverview(userId: string): Promise<Overview> {
  const [memberships, sessionStats, goalDays, wallet, person] = await Promise.all([
    prisma.groupMember.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { joinedAt: "asc" },
      select: {
        role: true,
        currentStreak: true,
        longestStreak: true,
        group: { select: { id: true, name: true, currentStreak: true } },
      },
    }),
    prisma.practiceSession.aggregate({
      // Only practices that count (at least one minute), the same rule as streaks.
      where: {
        userId,
        state: "STOPPED",
        durationSeconds: { gte: MIN_QUALIFYING_SECONDS },
      },
      _count: { _all: true },
      _sum: { durationSeconds: true },
    }),
    // Days you reached the 30-minute goal, counted once per day (not once per group).
    prisma.soloProgress.count({ where: { userId, goalMet: true } }),
    readBalances(prisma, userId),
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        timezone: true,
        graceMinutes: true,
        soloCurrentStreak: true,
        soloLongestStreak: true,
        soloLastClosedDate: true,
      },
    }),
  ]);

  // Today's solo progress, using the same date rule as a practice stop.
  const soloDate = firstOpenDate(
    practiceDateFor(new Date(), person.timezone, person.graceMinutes),
    person.soloLastClosedDate ? person.soloLastClosedDate.toISOString().slice(0, 10) : null,
  );
  const soloToday = await prisma.soloProgress.findUnique({
    where: { userId_practiceDate: { userId, practiceDate: dateOnly(soloDate) } },
    select: { totalSeconds: true, goalMet: true },
  });

  const groups = memberships.map((m) => ({
    id: m.group.id,
    name: m.group.name,
    role: m.role,
    myCurrentStreak: m.currentStreak,
    myLongestStreak: m.longestStreak,
    groupStreak: m.group.currentStreak,
  }));

  return {
    stats: {
      sessions: sessionStats._count._all,
      practiceSeconds: sessionStats._sum.durationSeconds ?? 0,
      goalDays,
      bestCurrentStreak: Math.max(0, ...groups.map((g) => g.myCurrentStreak)),
      bestEverStreak: Math.max(person.soloLongestStreak, ...groups.map((g) => g.myLongestStreak)),
    },
    groups,
    wallet,
    solo: {
      currentStreak: person.soloCurrentStreak,
      longestStreak: person.soloLongestStreak,
      today: {
        practiceDate: soloDate,
        totalSeconds: soloToday?.totalSeconds ?? 0,
        goalMet: soloToday?.goalMet ?? false,
      },
    },
  };
}

export type PublicProfile = {
  id: string;
  name: string;
  locality: string | null;
  instruments: string[];
  genres: string[];
  experienceYears: number | null;
  bio: string | null;
  openToTeaching: boolean;
  bestStreak: number;
  memberSince: Date;
  isSelf: boolean;
  /** Your latest contact request to this person, if any. Always null on your own profile. */
  contactRequest: RequestSummary | null;
};

/**
 * A profile is visible to its owner always, and to other signed-in users only
 * when the owner made it public. Anything else looks exactly like "not found".
 * Private groups are never listed here; only a single best-streak number is.
 */
export async function getPublicProfile(
  viewerId: string,
  targetId: string,
): Promise<PublicProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      name: true,
      createdAt: true,
      profile: {
        select: {
          locality: true,
          instruments: true,
          genres: true,
          experienceYears: true,
          bio: true,
          openToTeaching: true,
          isPublic: true,
        },
      },
      memberships: { select: { longestStreak: true } },
    },
  });
  if (!user) return null;
  const isSelf = viewerId === targetId;
  if (!isSelf && !user.profile?.isPublic) return null;
  const contactRequest = isSelf ? null : await getLatestRequestSummary(viewerId, targetId);

  return {
    id: user.id,
    name: user.name,
    locality: user.profile?.locality ?? null,
    instruments: user.profile?.instruments ?? [],
    genres: user.profile?.genres ?? [],
    experienceYears: user.profile?.experienceYears ?? null,
    bio: user.profile?.bio ?? null,
    openToTeaching: user.profile?.openToTeaching ?? false,
    bestStreak: Math.max(0, ...user.memberships.map((m) => m.longestStreak)),
    memberSince: user.createdAt,
    isSelf,
    contactRequest,
  };
}

// Demo data: five musicians, one group with two weeks of history, and real
// streaks produced by running the SAME day-close code the app uses.
//
//   npm run seed
//
// Safe to run repeatedly: it removes the previous demo users first. Only
// accounts ending in @demo.aaroh.app are ever touched.

import "dotenv/config";
import { prisma } from "../lib/db/prisma";
import { hashPassword } from "../lib/auth/password";
import { closeGroupDays } from "../lib/db/day-close";
import { closeSoloDays } from "../lib/db/solo-day-close";
import { DAILY_GOAL_MINUTES } from "../lib/practice/goals";
import { practiceDateFor } from "../lib/practice/practice-date";
import { awardKey, dateOnly, soloAwardKey } from "../lib/practice/progress";
import { addDays } from "../lib/streaks/dates";

const DOMAIN = "@demo.aaroh.app";
const PASSWORD = process.env.SEED_PASSWORD ?? "DemoPass123!";
const TIMEZONE = "Asia/Kolkata";
const GRACE = 180;
const GOAL_MINUTES = DAILY_GOAL_MINUTES; // fixed at 30 for every group and the solo streak
const INVITE_CODE = "SADHANA7";
const HISTORY_DAYS = 15;

type Person = {
  key: string;
  name: string;
  profile: {
    locality: string;
    instruments: string[];
    genres: string[];
    experienceYears: number;
    bio: string;
    openToTeaching: boolean;
    isPublic: boolean;
  };
  /** Days ago (1 = yesterday) on which this person did NOT practise. */
  missed: number[];
  /** Today's practice so far, in minutes (0 = nothing yet). */
  todayMinutes: number;
};

const PEOPLE: Person[] = [
  {
    key: "meera", name: "Meera Raghavan", missed: [], todayMinutes: 35,
    profile: { locality: "Mylapore, Chennai", instruments: ["Veena", "Vocals"], genres: ["Carnatic"], experienceYears: 12,
      bio: "Learning under a senior vidwan. Currently working on varnams and manodharma.", openToTeaching: true, isPublic: true },
  },
  {
    key: "ishaan", name: "Ishaan Nair", missed: [9], todayMinutes: 0,
    profile: { locality: "Indiranagar, Bengaluru", instruments: ["Violin"], genres: ["Carnatic", "Indian fusion"], experienceYears: 7,
      bio: "Accompanist in training. Looking for people to jam ragas with on weekends.", openToTeaching: false, isPublic: true },
  },
  {
    key: "kavya", name: "Kavya Iyer", missed: [4], todayMinutes: 10,
    profile: { locality: "Dadar, Mumbai", instruments: ["Tabla"], genres: ["Hindustani"], experienceYears: 9,
      bio: "Teen taal every morning. Always open to riyaaz buddies.", openToTeaching: true, isPublic: true },
  },
  {
    key: "arjun", name: "Arjun Menon", missed: [], todayMinutes: 21,
    profile: { locality: "Kothrud, Pune", instruments: ["Guitar", "Keyboard"], genres: ["Rock", "Indian fusion"], experienceYears: 5,
      bio: "Bringing Carnatic ideas into a rock band.", openToTeaching: false, isPublic: true },
  },
  {
    key: "nisha", name: "Nisha Patel", missed: [], todayMinutes: 0,
    profile: { locality: "Banjara Hills, Hyderabad", instruments: ["Flute"], genres: ["Hindustani", "Carnatic"], experienceYears: 4,
      bio: "Private profile, to show what a hidden profile looks like.", openToTeaching: false, isPublic: false },
  },
];

// More public musicians so that Find musicians has something to search. They are not in
// the demo group; they exist only to show the filters.
const EXTRAS: Array<{ key: string; name: string; profile: Person["profile"] }> = [
  { key: "anand", name: "Anand Krishnan", profile: { locality: "T. Nagar, Chennai", instruments: ["Mridangam"], genres: ["Carnatic"], experienceYears: 18,
      bio: "Percussionist and teacher. Beginners welcome, I teach in person and online.", openToTeaching: true, isPublic: true } },
  { key: "lakshmi", name: "Lakshmi Venkat", profile: { locality: "Adyar, Chennai", instruments: ["Vocals"], genres: ["Carnatic", "Devotional"], experienceYears: 22,
      bio: "Vocal teacher for children and adults, with a focus on voice culture.", openToTeaching: true, isPublic: true } },
  { key: "rohan", name: "Rohan Deshmukh", profile: { locality: "Kothrud, Pune", instruments: ["Sitar"], genres: ["Hindustani"], experienceYears: 11,
      bio: "Evening riyaaz, raag Yaman this month.", openToTeaching: false, isPublic: true } },
  { key: "farah", name: "Farah Khan", profile: { locality: "Bandra, Mumbai", instruments: ["Vocals", "Harmonium"], genres: ["Ghazal", "Hindustani"], experienceYears: 14,
      bio: "Ghazal singer. Happy to teach harmonium basics.", openToTeaching: true, isPublic: true } },
  { key: "sanjay", name: "Sanjay Pillai", profile: { locality: "Indiranagar, Bengaluru", instruments: ["Keyboard", "Piano"], genres: ["Film music", "Jazz"], experienceYears: 6,
      bio: "Session player looking for a band.", openToTeaching: false, isPublic: true } },
  { key: "divya", name: "Divya Subramanian", profile: { locality: "Mylapore, Chennai", instruments: ["Violin"], genres: ["Carnatic", "Western classical"], experienceYears: 9,
      bio: "Violin student, learning to accompany concerts.", openToTeaching: false, isPublic: true } },
  { key: "tarun", name: "Tarun Rao", profile: { locality: "Jubilee Hills, Hyderabad", instruments: ["Guitar"], genres: ["Rock", "Indian fusion"], experienceYears: 3,
      bio: "Just started, practising scales daily.", openToTeaching: false, isPublic: true } },
];

const emailOf = (key: string) => `${key}${DOMAIN}`;

async function resetDemoData() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: DOMAIN } },
    select: { id: true },
  });
  if (users.length === 0) return;
  const userIds = users.map((u) => u.id);
  const groups = await prisma.group.findMany({
    where: { ownerId: { in: userIds } },
    select: { id: true },
  });
  const groupIds = groups.map((g) => g.id);

  await prisma.$transaction([
    prisma.auditLog.deleteMany({
      where: {
        OR: [
          { actorId: { in: userIds } },
          { targetUserId: { in: userIds } },
          { groupId: { in: groupIds } },
        ],
      },
    }),
    prisma.pointsFreezeLedger.deleteMany({
      where: { OR: [{ userId: { in: userIds } }, { groupId: { in: groupIds } }] },
    }),
    prisma.dailyProgress.deleteMany({
      where: { OR: [{ userId: { in: userIds } }, { groupId: { in: groupIds } }] },
    }),
    prisma.practiceSession.deleteMany({ where: { userId: { in: userIds } } }),
    prisma.groupMember.deleteMany({
      where: { OR: [{ userId: { in: userIds } }, { groupId: { in: groupIds } }] },
    }),
    prisma.group.deleteMany({ where: { id: { in: groupIds } } }),
    prisma.userProfile.deleteMany({ where: { userId: { in: userIds } } }),
    prisma.user.deleteMany({ where: { id: { in: userIds } } }),
  ]);
}

/** Deterministic "looks human" practice length, 30 to 44 minutes. */
function minutesFor(personIndex: number, daysAgo: number): number {
  return GOAL_MINUTES + ((personIndex * 7 + daysAgo * 3) % 15);
}

async function main() {
  const now = new Date();
  const today = practiceDateFor(now, TIMEZONE, GRACE);
  console.log(`Seeding for practice date ${today} ...`);

  await resetDemoData();

  const passwordHash = await hashPassword(PASSWORD);
  const joined = new Date(`${addDays(today, -(HISTORY_DAYS + 1))}T05:00:00.000Z`);

  // 1. Users and profiles
  const ids = new Map<string, string>();
  for (const person of PEOPLE) {
    const user = await prisma.user.create({
      data: {
        email: emailOf(person.key),
        passwordHash,
        name: person.name,
        createdAt: joined,
        profile: { create: person.profile },
      },
      select: { id: true },
    });
    ids.set(person.key, user.id);
  }
  const ownerId = ids.get("meera")!;

  for (const extra of EXTRAS) {
    const created = await prisma.user.create({
      data: {
        email: emailOf(extra.key),
        passwordHash,
        name: extra.name,
        createdAt: joined,
        profile: { create: extra.profile },
      },
      select: { id: true },
    });
    ids.set(extra.key, created.id);
  }

  // Contact requests, so the Requests page has something in it. Meera has one waiting
  // for her answer and one she sent. Ishaan's request to Anand was approved.
  // The shared contact is a fake address; nothing here is a real person.
  const daysBefore = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);
  await prisma.contactRequest.createMany({
    data: [
      {
        requesterId: ids.get("arjun")!,
        targetId: ids.get("meera")!,
        introduction: "Arjun, guitarist in a fusion band",
        fromLocation: "Kothrud, Pune",
        message: "I want to bring Carnatic phrasing into my solos. Could we talk about a few lessons online?",
        status: "PENDING",
        createdAt: daysBefore(1),
      },
      {
        requesterId: ids.get("meera")!,
        targetId: ids.get("lakshmi")!,
        introduction: "Meera, veena student for twelve years",
        fromLocation: "Mylapore, Chennai",
        message: "I would like to work on my vocal practice for manodharma. Are you taking students?",
        status: "PENDING",
        createdAt: daysBefore(2),
      },
      {
        requesterId: ids.get("ishaan")!,
        targetId: ids.get("anand")!,
        introduction: "Ishaan, violinist who accompanies vocal concerts",
        fromLocation: "Indiranagar, Bengaluru",
        message: "I want to understand laya better to follow percussionists. Would you be open to a chat?",
        status: "APPROVED",
        sharedContact: "anand.demo@example.com (demo address, not real)",
        respondedAt: daysBefore(3),
        createdAt: daysBefore(5),
      },
    ],
  });

  // 2. The group, created two weeks ago, with everyone already a member
  const group = await prisma.group.create({
    data: {
      name: "Morning Riyaaz",
      timezone: TIMEZONE,
      ownerId,
      graceMinutes: GRACE,
      dailyGoalMinutes: GOAL_MINUTES,
      visibility: "PRIVATE",
      inviteCode: INVITE_CODE,
      createdAt: joined,
      members: {
        create: PEOPLE.map((person) => ({
          userId: ids.get(person.key)!,
          role: person.key === "meera" ? ("OWNER" as const) : ("MEMBER" as const),
          joinedAt: joined,
        })),
      },
    },
    select: { id: true },
  });
  await prisma.auditLog.create({
    data: { actorId: ownerId, groupId: group.id, action: "GROUP_CREATED" },
  });

  // 3. Kavya buys one freeze earlier on, so her missed day is covered by day-close
  const kavya = ids.get("kavya")!;
  await prisma.pointsFreezeLedger.createMany({
    data: [
      { userId: kavya, balanceType: "POINTS", entryType: "FREEZE_PURCHASE", amount: -50, idempotencyKey: "seed:kavya:freeze:points" },
      { userId: kavya, balanceType: "FREEZES", entryType: "FREEZE_PURCHASE", amount: 1, idempotencyKey: "seed:kavya:freeze:freeze" },
    ],
  });

  // 4. History: one stopped session, one progress row and one award per practised day
  for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo--) {
    const date = addDays(today, -daysAgo);
    for (const [index, person] of PEOPLE.entries()) {
      const userId = ids.get(person.key)!;
      const minutes =
        daysAgo === 0 ? person.todayMinutes : person.missed.includes(daysAgo) ? 0 : minutesFor(index, daysAgo);
      if (minutes === 0) continue;

      const seconds = minutes * 60;
      const startedAt = new Date(`${date}T01:30:00.000Z`); // 07:00 in India
      await prisma.practiceSession.create({
        data: {
          userId,
          state: "STOPPED",
          startedAt,
          stoppedAt: new Date(startedAt.getTime() + seconds * 1000),
          expiresAt: new Date(startedAt.getTime() + 4 * 3600 * 1000),
          durationSeconds: seconds,
          idempotencyKey: `seed:${person.key}:${date}`,
        },
      });
      const goalMet = seconds >= GOAL_MINUTES * 60;
      await prisma.dailyProgress.create({
        data: {
          groupId: group.id,
          userId,
          practiceDate: dateOnly(date),
          totalSeconds: seconds,
          goalMet,
          qualifiedAt: goalMet ? new Date(startedAt.getTime() + seconds * 1000) : null,
        },
      });
      // The same practice also feeds the solo streak (and earns solo points).
      await prisma.soloProgress.create({
        data: {
          userId,
          practiceDate: dateOnly(date),
          totalSeconds: seconds,
          goalMet,
          qualifiedAt: goalMet ? new Date(startedAt.getTime() + seconds * 1000) : null,
        },
      });
      if (goalMet) {
        await prisma.pointsFreezeLedger.create({
          data: {
            userId,
            groupId: null,
            balanceType: "POINTS",
            entryType: "PRACTICE_AWARD",
            amount: 10,
            idempotencyKey: soloAwardKey(userId, date),
          },
        });
        await prisma.pointsFreezeLedger.create({
          data: {
            userId,
            groupId: group.id,
            balanceType: "POINTS",
            entryType: "PRACTICE_AWARD",
            amount: 10,
            idempotencyKey: awardKey(userId, group.id, date),
          },
        });
      }
    }
  }

  // 5. Let the real day-close job replay the history and compute every streak
  const result = await closeGroupDays(group.id, now);
  console.log(
    `Closed ${result.closedDates.length} days, ${result.streakBreaks} streak break(s), ${result.freezesSpent} freeze(s) spent.`,
  );

  // Solo streaks: the same day-close code, one person at a time
  let soloBreaks = 0;
  for (const person of PEOPLE) {
    const solo = await closeSoloDays(ids.get(person.key)!, now);
    soloBreaks += solo.streakBreaks;
  }
  console.log(`Solo streaks computed, ${soloBreaks} streak break(s).`);

  const finalGroup = await prisma.group.findUniqueOrThrow({
    where: { id: group.id },
    select: { currentStreak: true, longestStreak: true },
  });
  console.log(`Group streak: ${finalGroup.currentStreak} (best ${finalGroup.longestStreak})`);

  console.log("\nDemo accounts (same password for all):");
  for (const person of PEOPLE) console.log(`  ${emailOf(person.key)}`);
  console.log(`  password: ${PASSWORD}`);
  console.log(`  plus ${EXTRAS.length} more public musicians for Find musicians (not in the group)`);
  console.log(`  group invite code: ${INVITE_CODE}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

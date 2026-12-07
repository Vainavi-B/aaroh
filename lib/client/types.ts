export type User = { id: string; email: string; name: string; timezone: string };

export type Group = {
  id: string;
  name: string;
  timezone: string;
  dailyGoalMinutes: number;
  graceMinutes: number;
  visibility: "PUBLIC" | "PRIVATE";
  currentStreak: number;
  longestStreak: number;
  lastCompletedDate: string | null;
  createdAt: string;
  role?: "OWNER" | "MEMBER";
  myRole?: "OWNER" | "MEMBER" | null;
  inviteCode?: string;
};

export type Member = {
  userId: string;
  name: string;
  role: "OWNER" | "MEMBER";
  joinedAt: string;
  currentStreak: number;
  longestStreak: number;
};

export type Wallet = {
  points: number;
  freezes: number;
  freezeCost: number;
  maxFreezes: number;
};

export type PracticeSession = {
  id: string;
  state: "CREATED" | "RUNNING" | "STOPPED" | "EXPIRED";
  startedAt: string | null;
  stoppedAt: string | null;
  expiresAt: string | null;
  durationSeconds: number | null;
};

export type GroupProgress = {
  groupId: string;
  practiceDate: string;
  totalSeconds: number;
  goalMet: boolean;
  pointsAwarded: boolean;
};

export type TodayMember = {
  userId: string;
  name: string;
  role: "OWNER" | "MEMBER";
  totalSeconds: number;
  goalMet: boolean;
  freezeUsed: boolean;
};

export type Today = {
  practiceDate: string;
  goalMinutes: number;
  members: TodayMember[];
};

export type MyProfile = {
  name: string;
  email: string;
  locality: string;
  instruments: string[];
  genres: string[];
  experienceYears: number | null;
  bio: string;
  isPublic: boolean;
};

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
};

export type PublicProfile = {
  id: string;
  name: string;
  locality: string | null;
  instruments: string[];
  genres: string[];
  experienceYears: number | null;
  bio: string | null;
  bestStreak: number;
  memberSince: string;
  isSelf: boolean;
};

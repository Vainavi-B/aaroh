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

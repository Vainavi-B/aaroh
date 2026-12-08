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
  openToTeaching: boolean;
  isPublic: boolean;
  graceMinutes: number;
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
  solo: {
    currentStreak: number;
    longestStreak: number;
    today: { practiceDate: string; totalSeconds: number; goalMet: boolean };
  };
};

export type SoloProgress = {
  practiceDate: string;
  totalSeconds: number;
  goalMet: boolean;
  pointsAwarded: boolean;
};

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
  memberSince: string;
  isSelf: boolean;
  contactRequest: { id: string; status: ContactRequestStatus; sharedContact: string | null } | null;
};

export type MusicianCard = {
  id: string;
  name: string;
  locality: string | null;
  instruments: string[];
  genres: string[];
  experienceYears: number | null;
  openToTeaching: boolean;
  bioSnippet: string | null;
  bestStreak: number;
};

export type MusicianSearchResult = {
  results: MusicianCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ContactRequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "CANCELLED";

export type ReceivedRequest = {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterProfilePublic: boolean;
  introduction: string;
  fromLocation: string;
  message: string;
  status: ContactRequestStatus;
  createdAt: string;
  respondedAt: string | null;
  sharedContact: string | null;
};

export type SentRequest = {
  id: string;
  targetId: string;
  targetName: string;
  introduction: string;
  fromLocation: string;
  message: string;
  status: ContactRequestStatus;
  createdAt: string;
  respondedAt: string | null;
  sharedContact: string | null;
};

export type MyContactRequests = { received: ReceivedRequest[]; sent: SentRequest[] };

// Pure rules for turning one finished practice into a day's progress.

export const POINTS_PER_QUALIFYING_DAY = 10;

export type ProgressUpdate = {
  totalSeconds: number;
  goalMet: boolean;
  /** True only on the practice that first pushes the day over the goal. */
  newlyMet: boolean;
};

export function applyPractice(
  previousTotalSeconds: number,
  wasGoalMet: boolean,
  addedSeconds: number,
  dailyGoalMinutes: number,
): ProgressUpdate {
  const totalSeconds = previousTotalSeconds + addedSeconds;
  const reached = totalSeconds >= dailyGoalMinutes * 60;
  return {
    totalSeconds,
    goalMet: wasGoalMet || reached,
    newlyMet: !wasGoalMet && reached,
  };
}

/** Ledger idempotency key: awarding the same day twice becomes impossible. */
export function awardKey(
  userId: string,
  groupId: string,
  practiceDate: string,
): string {
  return `award:${userId}:${groupId}:${practiceDate}`;
}

/** Solo-day award key: one award per person per solo goal day, however many groups they are in. */
export function soloAwardKey(userId: string, practiceDate: string): string {
  return `award-solo:${userId}:${practiceDate}`;
}

/** "YYYY-MM-DD" -> a Date at UTC midnight, which Prisma stores as a DATE. */
export function dateOnly(practiceDate: string): Date {
  return new Date(`${practiceDate}T00:00:00.000Z`);
}

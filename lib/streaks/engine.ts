// The streak rules for ONE group on ONE closed day. Pure: no database.
//
// For every member who was in the group before the day began:
//   practised enough           -> QUALIFIED   (their streak +1)
//   missed but has a freeze    -> FROZEN      (streak kept, one freeze spent)
//   missed, no freeze          -> MISSED      (their streak resets to 0)
//
// The GROUP streak:
//   anyone MISSED                      -> BREAK     (group streak resets to 0)
//   nobody missed, someone QUALIFIED   -> INCREMENT (+1)
//   nobody missed, everyone FROZEN     -> HOLD      (unchanged)
//   nobody eligible                    -> NONE      (unchanged)

export type MemberDayInput = {
  userId: string;
  /** Group-local date the member joined, "YYYY-MM-DD". */
  joinedLocalDate: string;
  /** Did their stopped sessions reach the goal on this date? */
  qualified: boolean;
  /** A freeze was already applied to this date (makes re-runs safe). */
  alreadyFrozen: boolean;
  freezesAvailable: number;
  currentStreak: number;
  longestStreak: number;
};

export type MemberOutcome = "QUALIFIED" | "FROZEN" | "MISSED" | "NOT_ELIGIBLE";

export type MemberDayResult = {
  userId: string;
  outcome: MemberOutcome;
  /** True when a NEW freeze must be spent (ledger row + progress update). */
  spendFreeze: boolean;
  currentStreak: number;
  longestStreak: number;
  /** True when a member with a running streak just lost it. */
  streakBroken: boolean;
};

export type GroupOutcome = "INCREMENT" | "HOLD" | "BREAK" | "NONE";

export type GroupDayResult = {
  groupOutcome: GroupOutcome;
  currentStreak: number;
  longestStreak: number;
  members: MemberDayResult[];
};

export function evaluateDay(
  date: string,
  members: MemberDayInput[],
  group: { currentStreak: number; longestStreak: number },
): GroupDayResult {
  const results: MemberDayResult[] = members.map((m) => {
    // Joined on or after this date: the day started before they were here.
    if (m.joinedLocalDate >= date) {
      return {
        userId: m.userId,
        outcome: "NOT_ELIGIBLE",
        spendFreeze: false,
        currentStreak: m.currentStreak,
        longestStreak: m.longestStreak,
        streakBroken: false,
      };
    }
    if (m.qualified) {
      const streak = m.currentStreak + 1;
      return {
        userId: m.userId,
        outcome: "QUALIFIED",
        spendFreeze: false,
        currentStreak: streak,
        longestStreak: Math.max(m.longestStreak, streak),
        streakBroken: false,
      };
    }
    if (m.alreadyFrozen || m.freezesAvailable > 0) {
      return {
        userId: m.userId,
        outcome: "FROZEN",
        spendFreeze: !m.alreadyFrozen,
        currentStreak: m.currentStreak, // kept, not increased
        longestStreak: m.longestStreak,
        streakBroken: false,
      };
    }
    return {
      userId: m.userId,
      outcome: "MISSED",
      spendFreeze: false,
      currentStreak: 0,
      longestStreak: m.longestStreak,
      streakBroken: m.currentStreak > 0,
    };
  });

  const eligible = results.filter((r) => r.outcome !== "NOT_ELIGIBLE");
  let groupOutcome: GroupOutcome;
  if (eligible.length === 0) groupOutcome = "NONE";
  else if (eligible.some((r) => r.outcome === "MISSED")) groupOutcome = "BREAK";
  else if (eligible.some((r) => r.outcome === "QUALIFIED")) groupOutcome = "INCREMENT";
  else groupOutcome = "HOLD";

  let currentStreak = group.currentStreak;
  if (groupOutcome === "BREAK") currentStreak = 0;
  if (groupOutcome === "INCREMENT") currentStreak += 1;

  return {
    groupOutcome,
    currentStreak,
    longestStreak: Math.max(group.longestStreak, currentStreak),
    members: results,
  };
}

/**
 * The solo streak is a group of one: the same member rules (qualified, frozen
 * or missed) with no group around it. Reusing evaluateDay keeps the two streaks
 * from ever drifting apart.
 */
export function evaluateSoloDay(
  date: string,
  input: Omit<MemberDayInput, "userId" | "joinedLocalDate">,
): MemberDayResult {
  const result = evaluateDay(
    date,
    [{ userId: "solo", joinedLocalDate: "0000-01-01", ...input }],
    { currentStreak: 0, longestStreak: 0 },
  );
  return result.members[0];
}

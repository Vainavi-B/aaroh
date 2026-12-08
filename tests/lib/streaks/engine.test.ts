import { describe, expect, it } from "vitest";
import {
  evaluateDay,
  evaluateSoloDay,
  type MemberDayInput,
  type MemberDayResult,
} from "../../../lib/streaks/engine";
import { addDays } from "../../../lib/streaks/dates";

const DAY = "2026-01-10";

function member(over: Partial<MemberDayInput> & { userId: string }): MemberDayInput {
  return {
    joinedLocalDate: "2026-01-01",
    qualified: true,
    alreadyFrozen: false,
    freezesAvailable: 0,
    currentStreak: 0,
    longestStreak: 0,
    ...over,
  };
}
const grp = (currentStreak = 0, longestStreak = 0) => ({ currentStreak, longestStreak });

describe("evaluateDay: group outcome", () => {
  it("everyone qualified -> group streak +1", () => {
    const r = evaluateDay(DAY, [member({ userId: "a" }), member({ userId: "b" })], grp(4, 4));
    expect(r.groupOutcome).toBe("INCREMENT");
    expect(r.currentStreak).toBe(5);
    expect(r.longestStreak).toBe(5);
  });
  it("one member missed with no freeze -> group streak resets, longest kept", () => {
    const r = evaluateDay(
      DAY,
      [member({ userId: "a" }), member({ userId: "b", qualified: false, currentStreak: 3 })],
      grp(7, 9),
    );
    expect(r.groupOutcome).toBe("BREAK");
    expect(r.currentStreak).toBe(0);
    expect(r.longestStreak).toBe(9);
  });
  it("a freeze covers the miss -> group continues", () => {
    const r = evaluateDay(
      DAY,
      [member({ userId: "a" }), member({ userId: "b", qualified: false, freezesAvailable: 1 })],
      grp(2, 2),
    );
    expect(r.groupOutcome).toBe("INCREMENT");
    expect(r.currentStreak).toBe(3);
  });
  it("everyone frozen and nobody practised -> streak held, not increased", () => {
    const r = evaluateDay(
      DAY,
      [member({ userId: "a", qualified: false, freezesAvailable: 1 })],
      grp(5, 5),
    );
    expect(r.groupOutcome).toBe("HOLD");
    expect(r.currentStreak).toBe(5);
  });
  it("no eligible members -> group unchanged", () => {
    const r = evaluateDay(DAY, [member({ userId: "a", joinedLocalDate: DAY })], grp(2, 3));
    expect(r.groupOutcome).toBe("NONE");
    expect(r.currentStreak).toBe(2);
    expect(r.longestStreak).toBe(3);
  });
  it("an empty group is unchanged", () =>
    expect(evaluateDay(DAY, [], grp(1, 1)).groupOutcome).toBe("NONE"));
});

describe("evaluateDay: members", () => {
  const one = (m: MemberDayInput): MemberDayResult => evaluateDay(DAY, [m], grp()).members[0];

  it("joined the same day is not eligible and is not penalised", () => {
    const r = one(member({ userId: "a", joinedLocalDate: DAY, qualified: false, currentStreak: 2 }));
    expect(r.outcome).toBe("NOT_ELIGIBLE");
    expect(r.currentStreak).toBe(2);
  });
  it("joined the day before is eligible", () =>
    expect(
      one(member({ userId: "a", joinedLocalDate: "2026-01-09", qualified: false })).outcome,
    ).toBe("MISSED"));
  it("qualifying adds 1 and raises the personal best", () => {
    const r = one(member({ userId: "a", currentStreak: 4, longestStreak: 4 }));
    expect(r).toMatchObject({ outcome: "QUALIFIED", currentStreak: 5, longestStreak: 5 });
  });
  it("a miss resets the streak, keeps the best, and flags the break", () => {
    const r = one(member({ userId: "a", qualified: false, currentStreak: 6, longestStreak: 8 }));
    expect(r).toMatchObject({
      outcome: "MISSED",
      currentStreak: 0,
      longestStreak: 8,
      streakBroken: true,
    });
  });
  it("missing with a streak of 0 is not flagged as a break", () =>
    expect(one(member({ userId: "a", qualified: false })).streakBroken).toBe(false));
  it("a freeze keeps the streak and is spent exactly once", () => {
    const r = one(member({ userId: "a", qualified: false, currentStreak: 6, freezesAvailable: 2 }));
    expect(r).toMatchObject({ outcome: "FROZEN", spendFreeze: true, currentStreak: 6 });
  });
  it("re-running a closed day does not spend a second freeze", () => {
    const r = one(member({ userId: "a", qualified: false, alreadyFrozen: true, freezesAvailable: 0 }));
    expect(r).toMatchObject({ outcome: "FROZEN", spendFreeze: false });
  });
  it("qualifying wins over a stored freeze", () =>
    expect(one(member({ userId: "a", freezesAvailable: 3 })).spendFreeze).toBe(false));
});

// ---------------------------------------------------------------------------
// 30-day simulation: three members, scripted misses, running the engine day by
// day exactly the way the database job does (state carried from day to day).
// ---------------------------------------------------------------------------
describe("30-day simulation", () => {
  type State = { currentStreak: number; longestStreak: number; freezes: number };

  function simulate(missesByDay: Record<number, string[]>, startFreezes: Record<string, number>) {
    const ids = ["asha", "bala", "chitra"];
    const people: Record<string, State> = {};
    for (const id of ids)
      people[id] = { currentStreak: 0, longestStreak: 0, freezes: startFreezes[id] ?? 0 };
    let group = { currentStreak: 0, longestStreak: 0 };
    const history: { day: number; outcome: string; streak: number }[] = [];

    for (let day = 1; day <= 30; day++) {
      const date = addDays("2026-01-01", day); // joined on 2026-01-01, eligible from the 2nd
      const missed = missesByDay[day] ?? [];
      const result = evaluateDay(
        date,
        ids.map((id) =>
          member({
            userId: id,
            qualified: !missed.includes(id),
            freezesAvailable: people[id].freezes,
            currentStreak: people[id].currentStreak,
            longestStreak: people[id].longestStreak,
          }),
        ),
        group,
      );
      for (const m of result.members) {
        people[m.userId].currentStreak = m.currentStreak;
        people[m.userId].longestStreak = m.longestStreak;
        if (m.spendFreeze) people[m.userId].freezes -= 1;
      }
      group = { currentStreak: result.currentStreak, longestStreak: result.longestStreak };
      history.push({ day, outcome: result.groupOutcome, streak: group.currentStreak });
    }
    return { people, group, history };
  }

  it("perfect month: group streak is 30", () => {
    const { group, people } = simulate({}, {});
    expect(group).toEqual({ currentStreak: 30, longestStreak: 30 });
    expect(people.asha.currentStreak).toBe(30);
  });

  it("one unprotected miss on day 10 breaks the group; it rebuilds to 20", () => {
    const { group, people, history } = simulate({ 10: ["bala"] }, {});
    expect(history[8].streak).toBe(9);
    expect(history[9]).toMatchObject({ outcome: "BREAK", streak: 0 });
    expect(group).toEqual({ currentStreak: 20, longestStreak: 20 });
    expect(group.longestStreak).toBeGreaterThanOrEqual(9);
    expect(people.bala.currentStreak).toBe(20);
    expect(people.asha.currentStreak).toBe(30); // Asha never missed
    expect(people.asha.longestStreak).toBe(30);
  });

  it("a freeze on day 10 saves the month", () => {
    const { group, people } = simulate({ 10: ["bala"] }, { bala: 1 });
    expect(group.currentStreak).toBe(30); // Asha and Chitra practised, so the group still grows
    expect(people.bala.freezes).toBe(0);
    expect(people.bala.currentStreak).toBe(29);
  });

  it("only one freeze is spent for one missed day, never two", () => {
    const { people } = simulate({ 10: ["bala"] }, { bala: 3 });
    expect(people.bala.freezes).toBe(2);
  });

  it("two members miss the same day: both need freezes or the group breaks", () => {
    const covered = simulate({ 5: ["asha", "bala"] }, { asha: 1, bala: 1 });
    expect(covered.group.currentStreak).toBe(30);
    const half = simulate({ 5: ["asha", "bala"] }, { asha: 1 });
    expect(half.history[4].outcome).toBe("BREAK");
    expect(half.group.currentStreak).toBe(25);
  });
});

describe("evaluateSoloDay (a streak of one)", () => {
  const base = {
    qualified: true,
    alreadyFrozen: false,
    freezesAvailable: 0,
    currentStreak: 4,
    longestStreak: 9,
  };

  it("a goal day adds one to the streak", () => {
    const r = evaluateSoloDay(DAY, base);
    expect(r.outcome).toBe("QUALIFIED");
    expect(r.currentStreak).toBe(5);
    expect(r.longestStreak).toBe(9);
  });
  it("a new best streak raises the longest", () => {
    const r = evaluateSoloDay(DAY, { ...base, currentStreak: 9 });
    expect(r.currentStreak).toBe(10);
    expect(r.longestStreak).toBe(10);
  });
  it("a missed day with no freeze breaks the streak", () => {
    const r = evaluateSoloDay(DAY, { ...base, qualified: false });
    expect(r.outcome).toBe("MISSED");
    expect(r.currentStreak).toBe(0);
    expect(r.streakBroken).toBe(true);
  });
  it("a missed day with a freeze keeps the streak and spends the freeze", () => {
    const r = evaluateSoloDay(DAY, { ...base, qualified: false, freezesAvailable: 1 });
    expect(r.outcome).toBe("FROZEN");
    expect(r.spendFreeze).toBe(true);
    expect(r.currentStreak).toBe(4);
  });
  it("re-running a frozen day does not spend a second freeze", () => {
    const r = evaluateSoloDay(DAY, { ...base, qualified: false, alreadyFrozen: true, freezesAvailable: 3 });
    expect(r.outcome).toBe("FROZEN");
    expect(r.spendFreeze).toBe(false);
  });
  it("missing a day with no streak does not count as a break", () => {
    const r = evaluateSoloDay(DAY, { ...base, qualified: false, currentStreak: 0 });
    expect(r.outcome).toBe("MISSED");
    expect(r.streakBroken).toBe(false);
  });
});

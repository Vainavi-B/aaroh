// Practice-session state machine (pure logic: no database, no Next.js).
//
//   CREATED --START--> RUNNING --STOP---> STOPPED
//                         |
//                         +----EXPIRE--> EXPIRED
//
// STOPPED and EXPIRED are terminal: nothing can leave them. That is what makes
// "stop" safe to retry and impossible to count twice.

export type SessionState = "CREATED" | "RUNNING" | "STOPPED" | "EXPIRED";
export type SessionEvent = "START" | "STOP" | "EXPIRE";

/** A session left running this long is treated as abandoned and counts as 0. */
export const MAX_SESSION_SECONDS = 4 * 60 * 60;
/** Shorter sessions are stored but never count toward a day's goal. */
export const MIN_QUALIFYING_SECONDS = 60;

// Transition table: state -> event -> next state. Anything missing is illegal.
const TRANSITIONS: Record<
  SessionState,
  Partial<Record<SessionEvent, SessionState>>
> = {
  CREATED: { START: "RUNNING" },
  RUNNING: { STOP: "STOPPED", EXPIRE: "EXPIRED" },
  STOPPED: {},
  EXPIRED: {},
};

/** The next state, or null when the event is illegal in this state. */
export function nextState(
  state: SessionState,
  event: SessionEvent,
): SessionState | null {
  return TRANSITIONS[state][event] ?? null;
}

/** Whole seconds between start and stop (rounded down), clamped to [0, MAX]. */
export function computeDurationSeconds(startedAt: Date, stoppedAt: Date): number {
  const seconds = Math.floor((stoppedAt.getTime() - startedAt.getTime()) / 1000);
  return Math.min(Math.max(seconds, 0), MAX_SESSION_SECONDS);
}

export function qualifies(durationSeconds: number): boolean {
  return durationSeconds >= MIN_QUALIFYING_SECONDS;
}

/** True once a running session has been open for the maximum allowed time. */
export function isTooOld(startedAt: Date, now: Date): boolean {
  return now.getTime() - startedAt.getTime() >= MAX_SESSION_SECONDS * 1000;
}

export type StopDecision =
  | { kind: "stop"; durationSeconds: number }
  | { kind: "already_stopped" }
  | { kind: "expired" }
  | { kind: "illegal" };

/** What a "stop" request means for a session in this state at this moment. */
export function decideStop(
  state: SessionState,
  startedAt: Date,
  now: Date,
): StopDecision {
  switch (state) {
    case "STOPPED":
      return { kind: "already_stopped" }; // retry: same result, nothing counted twice
    case "EXPIRED":
      return { kind: "expired" };
    case "CREATED":
      return { kind: "illegal" }; // never started
    case "RUNNING":
      if (isTooOld(startedAt, now)) {
        return { kind: "expired" }; // the reaper has not run yet
      }
      return {
        kind: "stop",
        durationSeconds: computeDurationSeconds(startedAt, now),
      };
  }
}

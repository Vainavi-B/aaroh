// Calendar-date helpers for the day-close job. Dates are "YYYY-MM-DD" strings,
// which sort correctly as plain strings and carry no timezone surprises.

import { practiceDateFor } from "../practice/practice-date";

const MS_PER_DAY = 86_400_000;

export function addDays(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00.000Z`) + days * MS_PER_DAY;
  return new Date(ms).toISOString().slice(0, 10);
}

/** The group-local calendar date of an instant, with no grace applied. */
export function localDateOf(instant: Date, timeZone: string): string {
  return practiceDateFor(instant, timeZone, 0);
}

/**
 * The newest practice date that is finished and may be closed.
 * Practice for date D can still be logged until D+1 plus the grace window,
 * so D is closable once the CURRENT practice date has moved past D.
 */
export function latestClosableDate(
  now: Date,
  timeZone: string,
  graceMinutes: number,
): string {
  return addDays(practiceDateFor(now, timeZone, graceMinutes), -1);
}

/** Every date from `from` to `to`, inclusive, in order. Empty if from > to. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

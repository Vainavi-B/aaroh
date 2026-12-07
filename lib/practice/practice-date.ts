// Which calendar day does a practice count for?
//
// Rule (docs/DECISIONS.md): the group's LOCAL date of (stop time - grace).
// With a 3-hour grace window, stopping at 01:00 on the 8th counts for the 7th,
// and stopping at 03:00 sharp on the 8th counts for the 8th.
//
// We subtract the grace in real elapsed time first and only then convert to the
// group's timezone, so daylight-saving jumps cannot skew the result.

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, formatter); // small cache: building one is slow
  }
  return formatter;
}

/** Returns "YYYY-MM-DD" in the given IANA timezone. */
export function practiceDateFor(
  instant: Date,
  timeZone: string,
  graceMinutes: number,
): string {
  const shifted = new Date(instant.getTime() - graceMinutes * 60_000);
  const parts = formatterFor(timeZone).formatToParts(shifted);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

// Instruments and genres are small lists of short labels. Clean them up the
// same way everywhere: trim, collapse spaces, drop empties, drop duplicates
// (ignoring case, keeping the first spelling), and cap the length of the list.

export const MAX_TAGS = 6;
export const MAX_TAG_LENGTH = 40;

export function normalizeTags(input: string[], max: number = MAX_TAGS): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    if (tag === "") continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length === max) break;
  }
  return out;
}

/** An empty or whitespace-only text field is stored as "no value". */
export function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

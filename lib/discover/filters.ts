// Turns the search form's URL parameters into a clean, safe set of filters.
// Pure: no database, no browser. The database layer only ever sees what this returns.
//
// How matching works (decided here, applied in lib/db/discover.ts):
//   * text is compared in lower case, and a filter matches when it appears INSIDE the
//     stored text, so "violin" finds "Carnatic violin" and "chennai" finds "Mylapore, Chennai"
//   * several instruments (or genres) typed with commas mean "any of these"
//   * different filters combine with AND: a Chennai AND a veena AND open to teaching

import { z } from "zod";

export const PAGE_SIZE = 12;
export const MAX_PAGE = 100;
export const MAX_TERMS = 5;
export const MAX_TERM_LENGTH = 40;
export const MAX_TEXT_LENGTH = 80;
export const SORTS = ["experience", "name", "newest"] as const;
export type Sort = (typeof SORTS)[number];

export type DiscoverFilters = {
  keyword: string | null;
  locality: string | null;
  instruments: string[];
  genres: string[];
  openToTeaching: boolean;
  minYears: number | null;
  sort: Sort;
  page: number;
  pageSize: number;
  offset: number;
};

/** Trim, collapse spaces, lower-case and shorten. An empty result means "not used". */
export function cleanText(raw: string | null | undefined, max: number): string | null {
  if (raw === null || raw === undefined) return null;
  const text = raw.trim().replace(/\s+/g, " ").toLowerCase().slice(0, max).trim();
  return text === "" ? null : text;
}

/** "Veena, violin ,VEENA" becomes ["veena", "violin"]: split, clean, no repeats, at most five. */
export function parseTerms(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const piece of raw.split(",")) {
    const term = cleanText(piece, MAX_TERM_LENGTH);
    if (term === null || seen.has(term)) continue;
    seen.add(term);
    terms.push(term);
    if (terms.length === MAX_TERMS) break;
  }
  return terms;
}

const numbers = z.object({
  minYears: z.coerce.number().int().min(0).max(80).optional(),
  page: z.coerce.number().int().min(1).max(MAX_PAGE).optional(),
  sort: z.enum(SORTS).optional(),
  teaching: z.enum(["1", "true", "0", "false"]).optional(),
});

export type ParseResult =
  | { ok: true; filters: DiscoverFilters }
  | { ok: false; error: string };

export function parseDiscoverQuery(params: URLSearchParams): ParseResult {
  // An empty box in the form is sent as an empty value; treat it as "not set".
  const present = (name: string) => {
    const value = params.get(name);
    return value === null || value.trim() === "" ? undefined : value.trim();
  };

  const parsed = numbers.safeParse({
    minYears: present("minYears"),
    page: present("page"),
    sort: present("sort"),
    teaching: present("teaching"),
  });
  if (!parsed.success) return { ok: false, error: "Invalid search" };

  const page = parsed.data.page ?? 1;
  return {
    ok: true,
    filters: {
      keyword: cleanText(present("q"), MAX_TEXT_LENGTH),
      locality: cleanText(present("locality"), MAX_TEXT_LENGTH),
      instruments: parseTerms(present("instrument")),
      genres: parseTerms(present("genre")),
      openToTeaching: parsed.data.teaching === "1" || parsed.data.teaching === "true",
      minYears: parsed.data.minYears ?? null,
      sort: parsed.data.sort ?? "experience",
      page,
      pageSize: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    },
  };
}

export function totalPages(total: number, pageSize: number = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Which filters are in use, without their text. Safe to write to logs. */
export function filterSummary(f: DiscoverFilters) {
  return {
    keyword: f.keyword !== null,
    locality: f.locality !== null,
    instruments: f.instruments.length,
    genres: f.genres.length,
    openToTeaching: f.openToTeaching,
    minYears: f.minYears !== null,
    sort: f.sort,
    page: f.page,
  };
}

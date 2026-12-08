import { prisma } from "@/lib/db/prisma";
import { totalPages, type DiscoverFilters } from "@/lib/discover/filters";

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

type Row = {
  id: string;
  name: string;
  locality: string | null;
  instruments: string[];
  genres: string[];
  experience_years: number | null;
  open_to_teaching: boolean;
  bio: string | null;
  best_streak: number;
  total: number;
};

const BIO_SNIPPET = 160;

function snippet(bio: string | null): string | null {
  if (bio === null) return null;
  return bio.length <= BIO_SNIPPET ? bio : `${bio.slice(0, BIO_SNIPPET).trimEnd()}...`;
}

/**
 * Find musicians with a PUBLIC profile. Private profiles can never appear, and the
 * searcher never sees themselves. Email addresses are never selected.
 *
 * Every value from the user is passed as a query parameter (the ${...} parts), never
 * glued into the SQL text, so nothing a person types can change the query.
 * `position(x in y)` is used instead of LIKE so that % and _ typed by a user are
 * ordinary characters.
 */
export async function searchMusicians(
  viewerId: string,
  f: DiscoverFilters,
): Promise<MusicianSearchResult> {
  const rows = await prisma.$queryRaw<Row[]>`
    WITH matched AS (
      SELECT
        u.id,
        u.name,
        u.created_at,
        p.locality,
        p.instruments,
        p.genres,
        p.experience_years,
        p.open_to_teaching,
        p.bio,
        (SELECT COALESCE(MAX(gm.longest_streak), 0)
           FROM group_members gm WHERE gm.user_id = u.id)::int AS best_streak
      FROM user_profiles p
      JOIN users u ON u.id = p.user_id
      WHERE p.is_public = true
        AND u.id <> ${viewerId}::uuid
        AND (${f.locality}::text IS NULL
             OR position(${f.locality}::text in lower(COALESCE(p.locality, ''))) > 0)
        AND (${f.minYears}::int IS NULL OR p.experience_years >= ${f.minYears}::int)
        AND (NOT ${f.openToTeaching}::boolean OR p.open_to_teaching)
        AND (cardinality(${f.instruments}::text[]) = 0 OR EXISTS (
              SELECT 1
              FROM unnest(p.instruments) AS t(v)
              CROSS JOIN unnest(${f.instruments}::text[]) AS q(term)
              WHERE position(q.term in lower(t.v)) > 0))
        AND (cardinality(${f.genres}::text[]) = 0 OR EXISTS (
              SELECT 1
              FROM unnest(p.genres) AS t(v)
              CROSS JOIN unnest(${f.genres}::text[]) AS q(term)
              WHERE position(q.term in lower(t.v)) > 0))
        AND (${f.keyword}::text IS NULL
             OR position(${f.keyword}::text in lower(concat_ws(' ',
                  u.name, p.locality, p.bio,
                  array_to_string(p.instruments, ' '),
                  array_to_string(p.genres, ' ')))) > 0)
    )
    SELECT m.*, (SELECT count(*) FROM matched)::int AS total
    FROM matched m
    ORDER BY
      CASE WHEN ${f.sort}::text = 'experience' THEN COALESCE(m.experience_years, -1) END DESC NULLS LAST,
      CASE WHEN ${f.sort}::text = 'newest' THEN m.created_at END DESC NULLS LAST,
      lower(m.name) ASC,
      m.id ASC
    LIMIT ${f.pageSize}::int OFFSET ${f.offset}::int
  `;

  const total = rows.length > 0 ? Number(rows[0].total) : 0;
  return {
    results: rows.map((r) => ({
      id: r.id,
      name: r.name,
      locality: r.locality,
      instruments: r.instruments,
      genres: r.genres,
      experienceYears: r.experience_years,
      openToTeaching: r.open_to_teaching,
      bioSnippet: snippet(r.bio),
      bestStreak: r.best_streak,
    })),
    total,
    page: f.page,
    pageSize: f.pageSize,
    totalPages: totalPages(total, f.pageSize),
  };
}

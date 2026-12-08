"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Field, inputClass, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { GENRES, INSTRUMENTS } from "@/lib/client/music-options";
import type { MusicianCard, MusicianSearchResult } from "@/lib/client/types";

type Form = {
  keyword: string;
  locality: string;
  instrument: string;
  genre: string;
  teaching: boolean;
  minYears: string;
  sort: "experience" | "name" | "newest";
  page: number;
};

const EMPTY: Form = {
  keyword: "",
  locality: "",
  instrument: "",
  genre: "",
  teaching: false,
  minYears: "",
  sort: "experience",
  page: 1,
};

const YEARS = [
  { value: "", label: "Any experience" },
  { value: "1", label: "1+ years" },
  { value: "3", label: "3+ years" },
  { value: "5", label: "5+ years" },
  { value: "10", label: "10+ years" },
  { value: "15", label: "15+ years" },
];

function toQueryString(form: Form): string {
  const params = new URLSearchParams();
  if (form.keyword.trim()) params.set("q", form.keyword.trim());
  if (form.locality.trim()) params.set("locality", form.locality.trim());
  if (form.instrument.trim()) params.set("instrument", form.instrument.trim());
  if (form.genre.trim()) params.set("genre", form.genre.trim());
  if (form.teaching) params.set("teaching", "1");
  if (form.minYears) params.set("minYears", form.minYears);
  params.set("sort", form.sort);
  if (form.page > 1) params.set("page", String(form.page));
  return params.toString();
}

export default function MusiciansPage() {
  return (
    <AppShell>
      <MusiciansView />
    </AppShell>
  );
}

function MusiciansView() {
  // `draft` is what is typed in the boxes; `applied` is what was last searched for.
  const [draft, setDraft] = useState<Form>(EMPTY);
  const [applied, setApplied] = useState<Form>(EMPTY);
  const queryString = toQueryString(applied);
  const [state, setState] = useState<{ key: string; data: MusicianSearchResult | null; error: string }>({
    key: "",
    data: null,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;
    api<MusicianSearchResult>(`/api/musicians?${queryString}`)
      .then((data) => {
        if (!cancelled) setState({ key: queryString, data, error: "" });
      })
      .catch((e: unknown) => {
        if (!cancelled) setState({ key: queryString, data: null, error: errorMessage(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [queryString]);

  const loading = state.key !== queryString;
  const data = state.data;
  const filtersUsed =
    applied.keyword.trim() !== "" ||
    applied.locality.trim() !== "" ||
    applied.instrument.trim() !== "" ||
    applied.genre.trim() !== "" ||
    applied.teaching ||
    applied.minYears !== "";

  function search(event: FormEvent) {
    event.preventDefault();
    setApplied({ ...draft, page: 1 });
  }

  function clear() {
    setDraft(EMPTY);
    setApplied(EMPTY);
  }

  function goToPage(page: number) {
    setApplied({ ...applied, page });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Find musicians</h1>
        <p className="mt-1 text-sm text-muted">
          Search musicians who made their profile public: find a teacher, a practice partner, or someone near you
          who plays your instrument.
        </p>
      </div>

      <Card>
        <form onSubmit={search} className="space-y-4">
          <Field label="Search" hint="A name or any keyword from a profile.">
            <input
              className={inputClass}
              value={draft.keyword}
              onChange={(e) => setDraft({ ...draft, keyword: e.target.value })}
              maxLength={80}
              placeholder="For example: varnam, band, beginners"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Locality" hint="Area or city.">
              <input
                className={inputClass}
                value={draft.locality}
                onChange={(e) => setDraft({ ...draft, locality: e.target.value })}
                maxLength={80}
                placeholder="Chennai"
              />
            </Field>
            <Field label="Instrument or voice" hint="Several, separated by commas.">
              <input
                className={inputClass}
                list="instrument-options"
                value={draft.instrument}
                onChange={(e) => setDraft({ ...draft, instrument: e.target.value })}
                maxLength={200}
                placeholder="Veena, violin"
              />
              <datalist id="instrument-options">
                {INSTRUMENTS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <Field label="Genre" hint="Several, separated by commas.">
              <input
                className={inputClass}
                list="genre-options"
                value={draft.genre}
                onChange={(e) => setDraft({ ...draft, genre: e.target.value })}
                maxLength={200}
                placeholder="Carnatic"
              />
              <datalist id="genre-options">
                {GENRES.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
          </div>

          <div className="grid items-end gap-4 sm:grid-cols-3">
            <Field label="Experience">
              <select
                className={inputClass}
                value={draft.minYears}
                onChange={(e) => setDraft({ ...draft, minYears: e.target.value })}
              >
                {YEARS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sort by">
              <select
                className={inputClass}
                value={draft.sort}
                onChange={(e) => setDraft({ ...draft, sort: e.target.value as Form["sort"] })}
              >
                <option value="experience">Most experienced</option>
                <option value="name">Name (A to Z)</option>
                <option value="newest">Newest members</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={draft.teaching}
                onChange={(e) => setDraft({ ...draft, teaching: e.target.checked })}
                className="h-4 w-4 accent-saffron"
              />
              <span className="font-medium">Open to teaching</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit">Search</Button>
            <Button type="button" variant="secondary" onClick={clear}>
              Clear
            </Button>
          </div>
        </form>
      </Card>

      {state.error && !loading ? <Notice>{state.error}</Notice> : null}

      <section aria-live="polite" aria-busy={loading}>
        {loading && !data ? <p className="text-sm text-muted">Searching...</p> : null}

        {data ? (
          <div className={loading ? "opacity-60" : ""}>
            <p className="mb-3 text-sm text-muted">
              {data.total === 0
                ? "No musicians found."
                : `${data.total} ${data.total === 1 ? "musician" : "musicians"} found${
                    data.totalPages > 1 ? ` | page ${data.page} of ${data.totalPages}` : ""
                  }`}
            </p>

            {data.results.length === 0 ? (
              <Card>
                <p className="text-sm text-muted">
                  {data.page > 1
                    ? "There are no results on this page."
                    : filtersUsed
                      ? "Nobody matches these filters. Try fewer filters, a bigger area, or a shorter word."
                      : "No other musician has made their profile public yet."}
                </p>
                <p className="mt-2 text-sm text-muted">
                  Only public profiles are searchable.{" "}
                  <Link href="/profile" className="font-medium text-indigo-deep underline">
                    Make yours public
                  </Link>{" "}
                  so others can find you.
                </p>
                {data.page > 1 ? (
                  <Button className="mt-3" variant="secondary" onClick={() => goToPage(1)}>
                    Back to the first page
                  </Button>
                ) : null}
              </Card>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2">
                {data.results.map((m) => (
                  <li key={m.id}>
                    <MusicianItem musician={m} />
                  </li>
                ))}
              </ul>
            )}

            {data.totalPages > 1 ? (
              <nav className="mt-6 flex items-center justify-between" aria-label="Pages of results">
                <Button variant="secondary" disabled={data.page <= 1 || loading} onClick={() => goToPage(data.page - 1)}>
                  Previous
                </Button>
                <span className="text-sm text-muted">
                  Page {data.page} of {data.totalPages}
                </span>
                <Button
                  variant="secondary"
                  disabled={data.page >= data.totalPages || loading}
                  onClick={() => goToPage(data.page + 1)}
                >
                  Next
                </Button>
              </nav>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function MusicianItem({ musician: m }: { musician: MusicianCard }) {
  return (
    <Link href={`/users/${m.id}`} className="block h-full">
      <Card className="h-full transition-colors hover:bg-saffron-soft/40">
        <div className="flex items-start gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-deep font-display text-xl text-white"
            aria-hidden="true"
          >
            {m.name.trim().charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-lg font-semibold">{m.name}</h2>
              {m.openToTeaching ? (
                <span className="rounded-full bg-leaf-soft px-2 py-0.5 text-xs font-medium text-leaf">
                  Open to teaching
                </span>
              ) : null}
            </div>
            <p className="text-sm text-muted">
              {m.locality ?? "Locality not shared"}
              {m.experienceYears !== null ? ` | ${m.experienceYears} years` : ""}
              {m.bestStreak > 0 ? ` | best streak ${m.bestStreak}` : ""}
            </p>
          </div>
        </div>

        {m.instruments.length > 0 || m.genres.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Instruments and genres">
            {m.instruments.map((v) => (
              <li key={`i-${v}`} className="rounded-full bg-saffron-soft px-3 py-1 text-xs text-saffron-dark">
                {v}
              </li>
            ))}
            {m.genres.map((v) => (
              <li key={`g-${v}`} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                {v}
              </li>
            ))}
          </ul>
        ) : null}

        {m.bioSnippet ? <p className="mt-3 text-sm leading-6">{m.bioSnippet}</p> : null}
      </Card>
    </Link>
  );
}

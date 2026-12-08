"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { TagInput } from "@/components/tag-input";
import { Button, Card, Field, inputClass, Notice, StreakBadge } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDuration } from "@/lib/client/format";
import { GENRES, INSTRUMENTS } from "@/lib/client/music-options";
import type { MyProfile, Overview } from "@/lib/client/types";

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileView />
    </AppShell>
  );
}

function ProfileView() {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  const fetchAll = useCallback(async () => {
    const [p, o] = await Promise.all([
      api<MyProfile>("/api/profile"),
      api<Overview>("/api/profile/overview"),
    ]);
    return { profile: p, overview: o };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((data) => {
        if (cancelled) return;
        setProfile(data.profile);
        setOverview(data.overview);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  if (!profile || !overview) {
    return <p className="text-sm text-muted">{error || "Loading..."}</p>;
  }

  const { stats, groups, wallet, solo } = overview;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-deep font-display text-3xl text-white"
            aria-hidden="true"
          >
            {profile.name.trim().charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold">{profile.name}</h1>
            <p className="text-sm text-muted">
              {profile.locality || "Add your locality"}
              {profile.instruments.length > 0 ? ` | ${profile.instruments.join(", ")}` : ""}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            profile.isPublic ? "bg-leaf-soft text-leaf" : "bg-line text-muted"
          }`}
        >
          {profile.isPublic ? "Profile is public" : "Profile is private"}
        </span>
      </div>

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Your practice in numbers
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat value={String(solo.currentStreak)} label="solo streak" />
          <Stat value={String(stats.bestCurrentStreak)} label="group streak" />
          <Stat value={String(stats.bestEverStreak)} label="best streak ever" />
          <Stat value={formatDuration(stats.practiceSeconds)} label="total practice" />
          <Stat value={String(stats.goalDays)} label="goal days" />
          <Stat value={String(stats.sessions)} label="sessions" />
          <Stat value={String(wallet.points)} label="points" />
          <Stat value={`${wallet.freezes}`} label="freezes held" />
        </div>
      </section>

      <section aria-labelledby="mygroups-heading">
        <h2 id="mygroups-heading" className="mb-3 font-display text-xl font-semibold">
          Your groups and streaks
        </h2>
        {groups.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              You are not in a group yet.{" "}
              <Link href="/dashboard" className="font-medium text-indigo-deep underline">
                Create or join one
              </Link>
              .
            </p>
          </Card>
        ) : (
          <Card className="divide-y divide-line p-0">
            {groups.map((g) => (
              <Link key={g.id} href={`/groups/${g.id}`} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-saffron-soft/40">
                <div>
                  <div className="font-medium">{g.name}</div>
                  <div className="text-xs text-muted">
                    {g.role === "OWNER" ? "Owner" : "Member"} | group streak {g.groupStreak}
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <StreakBadge value={g.myCurrentStreak} label="your streak" />
                  <span className="text-xs text-muted">best {g.myLongestStreak}</span>
                </div>
              </Link>
            ))}
          </Card>
        )}
      </section>

      <EditProfile
        initial={profile}
        onSaved={(saved) => {
          setProfile(saved);
        }}
      />
    </div>
  );
}

// Every choice is a whole number of minutes between 0 and 6 hours.
const GRACE_CHOICES = [0, 30, 60, 120, 180, 240, 300, 360];

function graceLabel(minutes: number): string {
  if (minutes === 0) return "None (the day ends at midnight)";
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? "" : "s"} after midnight`;
  }
  return `${minutes} minutes after midnight`;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card className="p-4">
      <div className="font-display text-2xl font-semibold text-indigo-deep">{value}</div>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
    </Card>
  );
}

function EditProfile({
  initial,
  onSaved,
}: {
  initial: MyProfile;
  onSaved: (saved: MyProfile) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [locality, setLocality] = useState(initial.locality);
  const [instruments, setInstruments] = useState(initial.instruments);
  const [genres, setGenres] = useState(initial.genres);
  const [years, setYears] = useState(initial.experienceYears === null ? "" : String(initial.experienceYears));
  const [bio, setBio] = useState(initial.bio);
  const [openToTeaching, setOpenToTeaching] = useState(initial.openToTeaching);
  const [isPublic, setIsPublic] = useState(initial.isPublic);
  const [grace, setGrace] = useState(initial.graceMinutes);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setBusy(true);
    try {
      const result = await api<MyProfile>("/api/profile", {
        method: "PUT",
        body: {
          name,
          locality,
          instruments,
          genres,
          experienceYears: years.trim() === "" ? null : Number(years),
          bio,
          openToTeaching,
          isPublic,
          graceMinutes: grace,
        },
      });
      onSaved(result);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="edit-heading">
      <h2 id="edit-heading" className="mb-3 font-display text-xl font-semibold">
        About you
      </h2>
      <Card>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
            </Field>
            <Field label="Locality" hint="City or area, for example Mylapore, Chennai.">
              <input className={inputClass} value={locality} onChange={(e) => setLocality(e.target.value)} maxLength={80} />
            </Field>
          </div>

          <TagInput label="Instruments or voice" hint="What you play or sing. Up to 6." values={instruments} onChange={setInstruments} suggestions={INSTRUMENTS} />
          <TagInput label="Genres you are trained in" hint="Up to 6." values={genres} onChange={setGenres} suggestions={GENRES} />

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Years of training" hint="Leave empty if you prefer not to say.">
              <input className={inputClass} type="number" min={0} max={80} value={years} onChange={(e) => setYears(e.target.value)} />
            </Field>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-line p-4 text-sm">
            <input
              type="checkbox"
              checked={openToTeaching}
              onChange={(e) => setOpenToTeaching(e.target.checked)}
              className="mt-1 h-4 w-4 accent-saffron"
            />
            <span>
              <span className="font-medium">I am open to teaching</span>
              <span className="block text-xs text-muted">
                Shows an &quot;Open to teaching&quot; badge on your public profile and lets students find you when
                they filter for teachers.
              </span>
            </span>
          </label>

          <Field
            label="My grace window"
            hint="Practice you finish up to this long after midnight still counts for the day before. It is yours alone and applies in every group and to your solo streak."
          >
            <select className={inputClass} value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
              {GRACE_CHOICES.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {graceLabel(minutes)}
                </option>
              ))}
            </select>
          </Field>

          <Field label="A line about you" hint="Your teacher or gharana, what you are working on, what you are looking for. 400 characters at most.">
            <textarea className={`${inputClass} min-h-24`} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={400} />
          </Field>

          <fieldset className="rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-medium">Who can see this</legend>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="mt-1 h-4 w-4 accent-saffron"
              />
              <span>
                <span className="font-medium">Make my profile public</span>
                <span className="block text-xs text-muted">
                  When on, other signed-in Aaroh users can see your name, locality, instruments, genres,
                  years of training, whether you are open to teaching, the line about you, and your best
                  streak, and they can find you in Find musicians. When off, only you can see this page. Your email, your groups and your points are never shown to others.
                </span>
              </span>
            </label>
          </fieldset>

          {error ? <Notice>{error}</Notice> : null}
          {saved ? <Notice kind="success">Saved.</Notice> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Saving..." : "Save profile"}
          </Button>
        </form>
      </Card>
    </section>
  );
}

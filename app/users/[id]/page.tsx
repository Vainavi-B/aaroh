"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Card, StreakBadge } from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import type { PublicProfile } from "@/lib/client/types";

export default function UserProfilePage() {
  return (
    <AppShell>
      <UserProfileView />
    </AppShell>
  );
}

function UserProfileView() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<PublicProfile>(`/api/users/${id}/profile`)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) setMissing(true);
        else setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (missing) {
    return (
      <Card>
        <h1 className="font-display text-2xl font-semibold">Profile not available</h1>
        <p className="mt-2 text-sm text-muted">This musician keeps their profile private, or it does not exist.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-indigo-deep underline">
          Back to your groups
        </Link>
      </Card>
    );
  }
  if (!profile) {
    return <p className="text-sm text-muted">{error || "Loading..."}</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <div className="flex items-center gap-4">
          <div
            className="flex h-20 w-20 items-center justify-center rounded-full bg-indigo-deep font-display text-4xl text-white"
            aria-hidden="true"
          >
            {profile.name.trim().charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold">{profile.name}</h1>
            <p className="text-sm text-muted">
              {profile.locality ?? "Locality not shared"} | on Aaroh since{" "}
              {new Date(profile.memberSince).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </p>
          </div>
        </div>
        {profile.isSelf ? (
          <p className="mt-4 text-sm">
            This is how others see you.{" "}
            <Link href="/profile" className="font-medium text-indigo-deep underline">
              Edit your profile
            </Link>
          </p>
        ) : null}
      </Card>

      {profile.bio ? (
        <Card>
          <p className="whitespace-pre-line text-sm leading-6">{profile.bio}</p>
        </Card>
      ) : null}

      <Card className="grid gap-6 sm:grid-cols-2">
        <TagBlock title="Plays or sings" values={profile.instruments} />
        <TagBlock title="Trained in" values={profile.genres} />
        <div>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Experience</h2>
          <p className="text-sm">
            {profile.experienceYears === null ? "Not shared" : `${profile.experienceYears} years`}
          </p>
        </div>
        <div>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Best streak</h2>
          <StreakBadge value={profile.bestStreak} label="days in a row" />
        </div>
      </Card>
    </div>
  );
}

function TagBlock({ title, values }: { title: string; values: string[] }) {
  return (
    <div>
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{title}</h2>
      {values.length === 0 ? (
        <p className="text-sm text-muted">Not shared</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {values.map((v) => (
            <li key={v} className="rounded-full bg-saffron-soft px-3 py-1 text-sm text-saffron-dark">
              {v}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

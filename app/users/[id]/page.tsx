"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Field, inputClass, Notice, StreakBadge } from "@/components/ui";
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
  const [version, setVersion] = useState(0);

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
  }, [id, version]);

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
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Teaching</h2>
          <p className="text-sm">
            {profile.openToTeaching ? (
              <span className="rounded-full bg-leaf-soft px-3 py-1 font-medium text-leaf">Open to teaching</span>
            ) : (
              "Not currently teaching"
            )}
          </p>
        </div>
        <div>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Best streak</h2>
          <StreakBadge value={profile.bestStreak} label="days in a row" />
        </div>
      </Card>

      {!profile.isSelf ? (
        <ContactSection profile={profile} onChanged={() => setVersion((v) => v + 1)} />
      ) : null}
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

function ContactSection({ profile, onChanged }: { profile: PublicProfile; onChanged: () => void }) {
  const request = profile.contactRequest;
  const [open, setOpen] = useState(false);
  const [introduction, setIntroduction] = useState("");
  const [fromLocation, setFromLocation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/contact-requests", {
        method: "POST",
        body: { targetUserId: profile.id, introduction, fromLocation, message },
      });
      setOpen(false);
      setIntroduction("");
      setFromLocation("");
      setMessage("");
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!request) return;
    setError("");
    setBusy(true);
    try {
      await api(`/api/contact-requests/${request.id}/cancel`, { method: "POST" });
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (request?.status === "APPROVED") {
    return (
      <Card>
        <h2 className="font-display text-xl font-semibold">Contact details</h2>
        <p className="mt-1 text-sm text-muted">{profile.name} approved your request and shared this with you.</p>
        <p className="mt-3 whitespace-pre-line rounded-lg bg-leaf-soft px-3 py-2 text-sm font-medium text-leaf">
          {request.sharedContact}
        </p>
        <p className="mt-2 text-xs text-muted">Only you can see this. Please use it respectfully.</p>
      </Card>
    );
  }

  if (request?.status === "PENDING") {
    return (
      <Card>
        <h2 className="font-display text-xl font-semibold">Contact request sent</h2>
        <p className="mt-1 text-sm text-muted">
          Waiting for {profile.name} to reply. If they approve, their contact details will appear here.
        </p>
        {error ? <div className="mt-3"><Notice>{error}</Notice></div> : null}
        <Button className="mt-3" variant="secondary" disabled={busy} onClick={withdraw}>
          Withdraw request
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="font-display text-xl font-semibold">Get in touch</h2>
      {request?.status === "DECLINED" ? (
        <p className="mt-1 text-sm text-muted">
          {profile.name} declined your last request. You can send a new one after 7 days.
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">
          Contact details are private. Send a short request, and if {profile.name} approves, they choose what to
          share with you.
        </p>
      )}

      {!open ? (
        <Button className="mt-3" onClick={() => setOpen(true)}>
          Request contact details
        </Button>
      ) : (
        <form onSubmit={send} className="mt-4 space-y-4">
          <Field label="Who are you?" hint="Your name and what you do, for example: Veena student, 3rd year.">
            <input
              className={inputClass}
              value={introduction}
              onChange={(e) => setIntroduction(e.target.value)}
              required
              minLength={2}
              maxLength={200}
            />
          </Field>
          <Field label="Where are you from?" hint="Your city or area.">
            <input
              className={inputClass}
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              required
              minLength={2}
              maxLength={80}
            />
          </Field>
          <Field label="Why do you want to connect?" hint="One to a few lines. 10 to 500 characters.">
            <textarea
              className={`${inputClass} min-h-24`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              minLength={10}
              maxLength={500}
            />
          </Field>
          <p className="text-xs text-muted">
            {profile.name} will see your name and what you write here. Your email and phone number are not shared.
          </p>
          {error ? <Notice>{error}</Notice> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Sending..." : "Send request"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

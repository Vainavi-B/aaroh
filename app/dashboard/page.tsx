"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell, useUser } from "@/components/app-shell";
import { Button, Card, Field, inputClass, Notice, StreakBadge } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { newKey } from "@/lib/client/format";
import type { Group, Overview, Wallet } from "@/lib/client/types";
import { DAILY_GOAL_MINUTES } from "@/lib/practice/goals";

export default function DashboardPage() {
  return (
    <AppShell>
      <Dashboard />
    </AppShell>
  );
}

function Dashboard() {
  const user = useUser();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchAll = useCallback(async () => {
    const [g, w, o] = await Promise.all([
      api<{ groups: Group[] }>("/api/groups"),
      api<Wallet>("/api/wallet"),
      api<Overview>("/api/profile/overview"),
    ]);
    return { groups: g.groups, wallet: w, overview: o };
  }, []);

  // Used after an action (buy, create, join) to refresh the page data.
  const load = useCallback(async () => {
    try {
      const data = await fetchAll();
      setGroups(data.groups);
      setWallet(data.wallet);
      setOverview(data.overview);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [fetchAll]);

  // First load: state is only set inside the promise callbacks.
  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((data) => {
        if (cancelled) return;
        setGroups(data.groups);
        setWallet(data.wallet);
        setOverview(data.overview);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  async function buyFreeze() {
    setError("");
    setMessage("");
    try {
      await api("/api/wallet/freezes", {
        method: "POST",
        headers: { "Idempotency-Key": newKey("freeze") },
      });
      setMessage("Freeze bought. It will cover one missed day automatically.");
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold">Hello, {user.name}</h1>
        <p className="mt-1 text-sm text-muted">Your groups and your practice wallet.</p>
      </div>

      {error ? <Notice>{error}</Notice> : null}
      {message ? <Notice kind="success">{message}</Notice> : null}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-8">
          <div>
            <div className="font-display text-3xl font-semibold text-indigo-deep">{wallet?.points ?? "-"}</div>
            <div className="text-xs uppercase tracking-wide text-muted">points</div>
          </div>
          <div>
            <div className="font-display text-3xl font-semibold text-indigo-deep">
              {wallet ? `${wallet.freezes}/${wallet.maxFreezes}` : "-"}
            </div>
            <div className="text-xs uppercase tracking-wide text-muted">freezes</div>
          </div>
        </div>
        <div className="text-right">
          <Button
            variant="secondary"
            onClick={buyFreeze}
            disabled={!wallet || wallet.points < wallet.freezeCost || wallet.freezes >= wallet.maxFreezes}
          >
            Buy a freeze{wallet ? ` (${wallet.freezeCost} points)` : ""}
          </Button>
          <p className="mt-1 text-xs text-muted">A freeze covers one missed day. You earn 10 points per goal day.</p>
        </div>
      </Card>

      <section aria-labelledby="solo-heading">
        <h2 id="solo-heading" className="mb-3 font-display text-xl font-semibold">
          Your solo streak
        </h2>
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <StreakBadge value={overview?.solo.currentStreak ?? 0} label="day solo streak" />
            <p className="mt-2 text-xs text-muted">
              Best {overview?.solo.longestStreak ?? 0}. Practise {DAILY_GOAL_MINUTES} minutes in a day, with or without a
              group, to keep it going.
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted">
              Today {Math.floor((overview?.solo.today.totalSeconds ?? 0) / 60)} of {DAILY_GOAL_MINUTES} min
            </div>
            <Link href="/practice" className="mt-2 inline-block text-sm font-medium text-indigo-deep underline">
              Practise now
            </Link>
          </div>
        </Card>
      </section>

      <section aria-labelledby="groups-heading">
        <h2 id="groups-heading" className="mb-3 font-display text-xl font-semibold">
          Your groups
        </h2>
        {groups === null && !error ? <p className="text-sm text-muted">Loading...</p> : null}
        {groups && groups.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              You are not in a group yet. Create one below, or join with an invite code.
            </p>
          </Card>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {groups?.map((group) => (
            <Link key={group.id} href={`/groups/${group.id}`} className="block rounded-2xl focus-visible:outline-2">
              <Card className="h-full transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold">{group.name}</h3>
                    <p className="mt-1 text-xs text-muted">
                      Goal {DAILY_GOAL_MINUTES} min a day
                      {group.role === "OWNER" ? " | You own this group" : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-xs font-medium text-saffron-dark">
                    {group.visibility === "PRIVATE" ? "Private" : "Public"}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <StreakBadge value={group.currentStreak} />
                  <span className="text-xs text-muted">Best {group.longestStreak}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <CreateGroup onDone={load} />
        <JoinGroup onDone={load} />
      </div>
    </div>
  );
}

function CreateGroup({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"PRIVATE" | "PUBLIC">("PRIVATE");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/groups", {
        body: { name, visibility },
      });
      setName("");
      await onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-4 font-display text-xl font-semibold">Create a group</h2>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Group name">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
        </Field>
        <p className="text-xs text-muted">
          Every group uses the same {DAILY_GOAL_MINUTES}-minute daily goal, added up across the day, so nobody has to
          change how long they play. Each member sets their own grace window in their profile.
        </p>
        <Field label="Who can see it">
          <select className={inputClass} value={visibility} onChange={(e) => setVisibility(e.target.value as "PRIVATE" | "PUBLIC")}>
            <option value="PRIVATE">Private (invite code only)</option>
            <option value="PUBLIC">Public</option>
          </select>
        </Field>
        {error ? <Notice>{error}</Notice> : null}
        <Button type="submit" disabled={busy}>
          {busy ? "Creating..." : "Create group"}
        </Button>
      </form>
    </Card>
  );
}

function JoinGroup({ onDone }: { onDone: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setOk("");
    setBusy(true);
    try {
      await api("/api/groups/join", { body: { inviteCode: code } });
      setCode("");
      setOk("You joined the group.");
      await onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-4 font-display text-xl font-semibold">Join with a code</h2>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Invite code" hint="8 letters and numbers, from the group owner.">
          <input
            className={`${inputClass} font-mono uppercase tracking-widest`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={8}
            autoComplete="off"
          />
        </Field>
        {error ? <Notice>{error}</Notice> : null}
        {ok ? <Notice kind="success">{ok}</Notice> : null}
        <Button type="submit" disabled={busy}>
          {busy ? "Joining..." : "Join group"}
        </Button>
      </form>
    </Card>
  );
}

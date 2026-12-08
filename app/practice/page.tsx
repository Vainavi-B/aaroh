"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Notice, StreakBadge } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatClock, formatDuration, newKey } from "@/lib/client/format";
import type { Group, GroupProgress, Overview, PracticeSession, SoloProgress } from "@/lib/client/types";
import { DAILY_GOAL_MINUTES } from "@/lib/practice/goals";

type CurrentResponse = {
  session: PracticeSession | null;
  elapsedSeconds?: number;
};

type StopResponse = {
  session: PracticeSession;
  countsTowardStreak?: boolean;
  progress?: GroupProgress[];
  solo?: SoloProgress | null;
  alreadyStopped?: boolean;
  expired?: boolean;
};

export default function PracticePage() {
  return (
    <AppShell>
      <Practice />
    </AppShell>
  );
}

function Practice() {
  const [session, setSession] = useState<PracticeSession | null>(null);
  // The browser clock only ticks the display; the server decides the real duration.
  const [baseMs, setBaseMs] = useState(0);
  const [now, setNow] = useState(0);
  const [groups, setGroups] = useState<Group[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [result, setResult] = useState<StopResponse | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchState = useCallback(async () => {
    const [current, g, o] = await Promise.all([
      api<CurrentResponse>("/api/practice-sessions/current"),
      api<{ groups: Group[] }>("/api/groups"),
      api<Overview>("/api/profile/overview"),
    ]);
    return { current, groups: g.groups, overview: o };
  }, []);

  const applyState = useCallback(
    (data: { current: CurrentResponse; groups: Group[]; overview: Overview }) => {
      setGroups(data.groups);
      setOverview(data.overview);
      if (data.current.session) {
        const clock = Date.now();
        setSession(data.current.session);
        setBaseMs(clock - (data.current.elapsedSeconds ?? 0) * 1000);
        setNow(clock);
      } else {
        setSession(null);
      }
    },
    [],
  );

  // Used after an action to re-read what the server says is running.
  const refresh = useCallback(async () => {
    try {
      applyState(await fetchState());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setReady(true);
    }
  }, [fetchState, applyState]);

  // First load: state is only set inside the promise callbacks.
  useEffect(() => {
    let cancelled = false;
    fetchState()
      .then((data) => {
        if (!cancelled) applyState(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchState, applyState]);

  const running = session?.state === "RUNNING";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);

  async function start() {
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const response = await api<{ session: PracticeSession }>("/api/practice-sessions", {
        method: "POST",
        headers: { "Idempotency-Key": newKey("start") },
      });
      const clock = Date.now();
      setSession(response.session);
      setBaseMs(clock);
      setNow(clock);
    } catch (e) {
      setError(errorMessage(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    if (!session) return;
    setError("");
    setBusy(true);
    try {
      const response = await api<StopResponse>(`/api/practice-sessions/${session.id}/stop`, {
        method: "POST",
      });
      setResult(response);
      setSession(null);
      await refresh(); // re-read the solo streak and today's totals
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const elapsed = running ? Math.max(0, (now - baseMs) / 1000) : 0;
  const groupName = (groupId: string) => groups.find((g) => g.id === groupId)?.name ?? "Group";
  const goalMinutes = () => DAILY_GOAL_MINUTES;
  const soloToday = overview?.solo.today;
  const soloPct = soloToday
    ? Math.min(100, Math.round((soloToday.totalSeconds / (DAILY_GOAL_MINUTES * 60)) * 100))
    : 0;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        <h1 className="font-display text-3xl font-semibold">Practice</h1>
        <p className="mt-1 text-sm text-muted">
          Press start, play, press stop. The clock is kept by the server, so closing this tab does not lose your time.
        </p>
      </div>

      {error ? <Notice>{error}</Notice> : null}

      {overview ? (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <StreakBadge value={overview.solo.currentStreak} label="day solo streak" />
            <span className="text-xs text-muted">Best {overview.solo.longestStreak}</span>
          </div>
          <div className="mt-3 flex justify-between text-sm">
            <span className="font-medium">Today</span>
            <span className="text-muted">
              {formatDuration(soloToday?.totalSeconds ?? 0)} of {DAILY_GOAL_MINUTES} min
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className={`h-full ${soloToday?.goalMet ? "bg-leaf" : "bg-saffron"}`} style={{ width: `${soloPct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            Every practice counts here, with or without a group. {DAILY_GOAL_MINUTES} minutes in a day keeps your streak
            going, and several sessions add up.
          </p>
        </Card>
      ) : null}

      <Card className="py-10 text-center">
        <div
          className="font-display text-7xl font-semibold tabular-nums text-indigo-deep"
          role="timer"
          aria-live="off"
          aria-label={running ? `Elapsed ${formatClock(elapsed)}` : "Timer stopped"}
        >
          {formatClock(elapsed)}
        </div>
        <div className="mt-8">
          {!ready ? (
            <p className="text-sm text-muted">Loading...</p>
          ) : running ? (
            <Button onClick={stop} disabled={busy} variant="danger" className="px-10 py-3 text-base">
              {busy ? "Stopping..." : "Stop practice"}
            </Button>
          ) : (
            <Button onClick={start} disabled={busy} className="px-10 py-3 text-base">
              {busy ? "Starting..." : "Start practice"}
            </Button>
          )}
        </div>
        {running ? (
          <p className="mt-4 text-xs text-muted">Sessions shorter than 1 minute are not counted. A session left running for 4 hours is discarded.</p>
        ) : null}
      </Card>

      {result ? (
        <Card>
          <h2 className="font-display text-xl font-semibold">
            {result.expired
              ? "That session expired"
              : result.alreadyStopped
                ? "Already stopped"
                : `Nice work: ${formatDuration(result.session.durationSeconds ?? 0)}`}
          </h2>
          {result.expired ? (
            <p className="mt-2 text-sm text-muted">It ran for more than 4 hours, so it did not count.</p>
          ) : null}
          {result.countsTowardStreak === false && !result.expired && !result.alreadyStopped ? (
            <p className="mt-2 text-sm text-muted">Under 1 minute, so this one does not count toward a streak.</p>
          ) : null}
          {result.solo ? (
            <p className="mt-3 text-sm">
              <span className="font-medium">Solo streak:</span>{" "}
              <span className="text-muted">
                {formatDuration(result.solo.totalSeconds)} of {DAILY_GOAL_MINUTES} min today
                {result.solo.goalMet ? " (goal met)" : ""}
              </span>
              {result.solo.pointsAwarded ? (
                <span className="ml-2 text-xs font-medium text-leaf">+10 points</span>
              ) : null}
            </p>
          ) : null}
          {result.progress && result.progress.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {result.progress.map((p) => {
                const goal = goalMinutes() * 60;
                const pct = goal > 0 ? Math.min(100, Math.round((p.totalSeconds / goal) * 100)) : 0;
                return (
                  <li key={p.groupId} className="text-sm">
                    <div className="flex justify-between">
                      <Link href={`/groups/${p.groupId}`} className="font-medium text-indigo-deep underline">
                        {groupName(p.groupId)}
                      </Link>
                      <span className="text-muted">
                        {formatDuration(p.totalSeconds)} of {goalMinutes()} min today
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                      <div className={`h-full ${p.goalMet ? "bg-leaf" : "bg-saffron"}`} style={{ width: `${pct}%` }} />
                    </div>
                    {p.pointsAwarded ? (
                      <p className="mt-1 text-xs font-medium text-leaf">Goal met: +10 points</p>
                    ) : p.goalMet ? (
                      <p className="mt-1 text-xs text-leaf">Goal already met today</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {ready && groups.length === 0 ? (
        <Notice kind="info">
          You are not in a group yet, so this practice only counts toward your solo streak.{" "}
          <Link href="/dashboard" className="font-medium underline">
            Create or join a group
          </Link>{" "}
          to share your streak with others.
        </Notice>
      ) : null}
    </div>
  );
}

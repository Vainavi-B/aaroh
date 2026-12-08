"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell, useUser } from "@/components/app-shell";
import { Button, Card, Field, inputClass, Notice, StreakBadge } from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { formatDuration } from "@/lib/client/format";
import { DAILY_GOAL_MINUTES } from "@/lib/practice/goals";
import type { Group, Member, Today } from "@/lib/client/types";

export default function GroupPage() {
  return (
    <AppShell>
      <GroupView />
    </AppShell>
  );
}

function GroupView() {
  const user = useUser();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [today, setToday] = useState<Today | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirmTransfer, setConfirmTransfer] = useState<string | null>(null);

  const fetchGroup = useCallback(async () => {
    const g = await api<Group>(`/api/groups/${id}`);
    let list: Member[] | null = null;
    let todayData: Today | null = null;
    if (g.myRole) {
      const [m, t] = await Promise.all([
        api<{ members: Member[] }>(`/api/groups/${id}/members`),
        api<Today>(`/api/groups/${id}/today`),
      ]);
      list = m.members;
      todayData = t;
    }
    return { group: g, members: list, today: todayData };
  }, [id]);

  const handleLoadError = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 404) setMissing(true);
    else setError(errorMessage(e));
  }, []);

  // Used after an action (remove, transfer, join) to refresh the page data.
  const load = useCallback(async () => {
    try {
      const data = await fetchGroup();
      setGroup(data.group);
      setMembers(data.members);
      setToday(data.today);
    } catch (e) {
      handleLoadError(e);
    }
  }, [fetchGroup, handleLoadError]);

  // First load: state is only set inside the promise callbacks.
  useEffect(() => {
    let cancelled = false;
    fetchGroup()
      .then((data) => {
        if (cancelled) return;
        setGroup(data.group);
        setMembers(data.members);
        setToday(data.today);
      })
      .catch((e: unknown) => {
        if (!cancelled) handleLoadError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchGroup, handleLoadError]);

  async function run(action: () => Promise<unknown>, success: string) {
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function leave() {
    setError("");
    try {
      await api(`/api/groups/${id}/leave`, { method: "POST" });
      router.push("/dashboard");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function remove(event: FormEvent, userId: string) {
    event.preventDefault();
    await run(
      () => api(`/api/groups/${id}/members/${userId}/remove`, { body: { reason } }),
      "Member removed.",
    );
    setRemoving(null);
    setReason("");
  }

  if (missing) {
    return (
      <Card>
        <h1 className="font-display text-2xl font-semibold">Group not found</h1>
        <p className="mt-2 text-sm text-muted">
          It may be private, or the link may be wrong.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-indigo-deep underline">
          Back to your groups
        </Link>
      </Card>
    );
  }
  if (!group) {
    return <p className="text-sm text-muted">{error || "Loading..."}</p>;
  }

  const isOwner = group.myRole === "OWNER";
  const isMember = !!group.myRole;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard" className="text-sm text-indigo-deep underline">
          All groups
        </Link>
        <h1 className="mt-2 font-display text-3xl font-semibold">{group.name}</h1>
        <p className="mt-1 text-sm text-muted">
          Goal {DAILY_GOAL_MINUTES} min a day | {group.timezone} |{" "}
          {group.visibility === "PRIVATE" ? "Private" : "Public"}
        </p>
      </div>

      {error ? <Notice>{error}</Notice> : null}
      {message ? <Notice kind="success">{message}</Notice> : null}

      <Card className="flex flex-wrap items-center justify-between gap-6">
        <StreakBadge value={group.currentStreak} label="group streak" />
        <div className="text-sm text-muted">
          Best streak <span className="font-semibold text-ink">{group.longestStreak}</span>
          {group.lastCompletedDate ? (
            <>
              {" "}
              | Last full day <span className="font-semibold text-ink">{group.lastCompletedDate.slice(0, 10)}</span>
            </>
          ) : null}
        </div>
        {isMember ? (
          <Link href="/practice" className="rounded-lg bg-saffron px-4 py-2 text-sm font-medium text-white hover:bg-saffron-dark">
            Go practise
          </Link>
        ) : (
          <Button onClick={() => run(() => api(`/api/groups/${id}/join`, { method: "POST" }), "You joined the group.")}>
            Join this group
          </Button>
        )}
      </Card>

      {isOwner && group.inviteCode ? (
        <Card>
          <h2 className="font-display text-lg font-semibold">Invite code</h2>
          <p className="mt-1 text-sm text-muted">Share this with people you want in the group. Only you can see it.</p>
          <div className="mt-3 flex items-center gap-3">
            <code className="rounded-lg bg-saffron-soft px-4 py-2 font-mono text-xl tracking-[0.3em] text-saffron-dark">
              {group.inviteCode}
            </code>
            <Button variant="secondary" onClick={() => navigator.clipboard.writeText(group.inviteCode ?? "")}>
              Copy
            </Button>
          </div>
        </Card>
      ) : null}

      {today ? <TodayPanel today={today} meId={user.id} /> : null}

      {members ? (
        <section aria-labelledby="members-heading">
          <h2 id="members-heading" className="mb-3 font-display text-xl font-semibold">
            Members ({members.length})
          </h2>
          <Card className="divide-y divide-line p-0">
            {members.map((member) => (
              <div key={member.userId} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">
                      <Link href={`/users/${member.userId}`} className="hover:text-indigo-deep hover:underline">
                        {member.name}
                      </Link>
                      {member.userId === user.id ? " (you)" : ""}
                    </div>
                    <div className="text-xs text-muted">
                      {member.role === "OWNER" ? "Owner" : "Member"} | joined{" "}
                      {new Date(member.joinedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right text-sm">
                      <div className="font-display text-xl font-semibold text-indigo-deep">{member.currentStreak}</div>
                      <div className="text-xs text-muted">best {member.longestStreak}</div>
                    </div>
                    {isOwner && member.userId !== user.id ? (
                      <div className="flex gap-1">
                        <Button variant="ghost" onClick={() => setConfirmTransfer(member.userId)}>
                          Make owner
                        </Button>
                        <Button variant="ghost" onClick={() => setRemoving(member.userId)}>
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>

                {confirmTransfer === member.userId ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-saffron-soft p-3 text-sm">
                    Give ownership of this group to {member.name}? You will become a regular member.
                    <Button
                      onClick={async () => {
                        await run(
                          () => api(`/api/groups/${id}/transfer-ownership`, { body: { newOwnerId: member.userId } }),
                          "Ownership transferred.",
                        );
                        setConfirmTransfer(null);
                      }}
                    >
                      Yes, transfer
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmTransfer(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : null}

                {removing === member.userId ? (
                  <form onSubmit={(e) => remove(e, member.userId)} className="mt-3 space-y-3 rounded-lg bg-danger-soft p-3">
                    <Field label={`Why are you removing ${member.name}?`} hint="3 to 200 characters. This is recorded for the group history.">
                      <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={200} />
                    </Field>
                    <div className="flex gap-2">
                      <Button variant="danger" type="submit">
                        Remove member
                      </Button>
                      <Button variant="secondary" type="button" onClick={() => setRemoving(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : null}
              </div>
            ))}
          </Card>
        </section>
      ) : null}

      {isMember && !isOwner ? (
        <div>
          <Button variant="secondary" onClick={leave}>
            Leave group
          </Button>
          <p className="mt-1 text-xs text-muted">Your streak in this group resets if you rejoin later.</p>
        </div>
      ) : null}
      {isOwner ? (
        <p className="text-xs text-muted">Owners cannot leave. Make someone else the owner first.</p>
      ) : null}
    </div>
  );
}

function TodayPanel({ today, meId }: { today: Today; meId: string }) {
  const goalSeconds = today.goalMinutes * 60;
  const done = today.members.filter((m) => m.goalMet || m.totalSeconds >= goalSeconds).length;
  const total = today.members.length;
  const allDone = done === total && total > 0;

  return (
    <section aria-labelledby="today-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="today-heading" className="font-display text-xl font-semibold">
          Today
        </h2>
        <p className="text-sm text-muted">
          Practice day {today.practiceDate} | goal {today.goalMinutes} min each
        </p>
      </div>
      <Card>
        <p className={`mb-4 text-sm font-medium ${allDone ? "text-leaf" : "text-ink"}`}>
          {allDone
            ? "Everyone has hit the goal today. The group streak is safe."
            : `${done} of ${total} have hit the goal. ${total - done} still to practise.`}
        </p>
        <ul className="space-y-3">
          {today.members.map((m) => {
            const met = m.goalMet || m.totalSeconds >= goalSeconds;
            const pct = goalSeconds > 0 ? Math.min(100, Math.round((m.totalSeconds / goalSeconds) * 100)) : 0;
            return (
              <li key={m.userId} className="text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {m.name}
                    {m.userId === meId ? " (you)" : ""}
                  </span>
                  <span className={met ? "font-medium text-leaf" : "text-muted"}>
                    {met ? "Goal met" : m.totalSeconds > 0 ? formatDuration(m.totalSeconds) : "Not yet"}
                  </span>
                </div>
                <div
                  className="mt-1 h-2 overflow-hidden rounded-full bg-line"
                  role="progressbar"
                  aria-label={`${m.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                >
                  <div className={`h-full ${met ? "bg-leaf" : "bg-saffron"}`} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}

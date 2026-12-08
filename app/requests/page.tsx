"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Field, inputClass, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type {
  ContactRequestStatus,
  MyContactRequests,
  ReceivedRequest,
  SentRequest,
} from "@/lib/client/types";

export default function RequestsPage() {
  return (
    <AppShell>
      <RequestsView />
    </AppShell>
  );
}

const STATUS_STYLE: Record<ContactRequestStatus, { label: string; className: string }> = {
  PENDING: { label: "Waiting", className: "bg-saffron-soft text-saffron-dark" },
  APPROVED: { label: "Approved", className: "bg-leaf-soft text-leaf" },
  DECLINED: { label: "Declined", className: "bg-line text-muted" },
  CANCELLED: { label: "Withdrawn", className: "bg-line text-muted" },
};

function StatusChip({ status }: { status: ContactRequestStatus }) {
  const s = STATUS_STYLE[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.className}`}>{s.label}</span>;
}

function when(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function RequestsView() {
  const [data, setData] = useState<MyContactRequests | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<MyContactRequests>("/api/contact-requests")
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const reload = () => setVersion((v) => v + 1);

  if (!data) {
    return <p className="text-sm text-muted">{error || "Loading..."}</p>;
  }

  // Requests waiting for you come first.
  const received = [...data.received].sort(
    (a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"),
  );
  const sent = [...data.sent].sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"));

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-3xl font-semibold">Requests</h1>
        <p className="mt-1 text-sm text-muted">
          Contact details are never shown on profiles. People ask first, and you decide what to share and with whom.
        </p>
      </div>

      <section aria-labelledby="received-heading" className="space-y-3">
        <h2 id="received-heading" className="font-display text-xl font-semibold">
          Requests to you
        </h2>
        {received.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              No one has asked for your contact details yet. Requests only reach you if your profile is public.
            </p>
          </Card>
        ) : (
          received.map((r) => <ReceivedCard key={r.id} request={r} onChanged={reload} />)
        )}
      </section>

      <section aria-labelledby="sent-heading" className="space-y-3">
        <h2 id="sent-heading" className="font-display text-xl font-semibold">
          Requests you sent
        </h2>
        {sent.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              You have not asked anyone yet.{" "}
              <Link href="/musicians" className="font-medium text-indigo-deep underline">
                Find musicians
              </Link>{" "}
              and open a profile to request contact details.
            </p>
          </Card>
        ) : (
          sent.map((r) => <SentCard key={r.id} request={r} onChanged={reload} />)
        )}
      </section>
    </div>
  );
}

function Details({
  introduction,
  fromLocation,
  message,
}: {
  introduction: string;
  fromLocation: string;
  message: string;
}) {
  return (
    <dl className="mt-3 space-y-2 text-sm">
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted">Who</dt>
        <dd>{introduction}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted">From</dt>
        <dd>{fromLocation}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted">Why</dt>
        <dd className="whitespace-pre-line">{message}</dd>
      </div>
    </dl>
  );
}

function ReceivedCard({ request: r, onChanged }: { request: ReceivedRequest; onChanged: () => void }) {
  const [approving, setApproving] = useState(false);
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(path: string, body?: unknown) {
    setError("");
    setBusy(true);
    try {
      await api(`/api/contact-requests/${r.id}/${path}`, { method: "POST", body });
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-lg font-semibold">{r.requesterName}</h3>
          <StatusChip status={r.status} />
        </div>
        <span className="text-xs text-muted">{when(r.createdAt)}</span>
      </div>
      <Details introduction={r.introduction} fromLocation={r.fromLocation} message={r.message} />
      {r.requesterProfilePublic ? (
        <Link href={`/users/${r.requesterId}`} className="mt-3 inline-block text-sm font-medium text-indigo-deep underline">
          View their profile
        </Link>
      ) : null}

      {r.status === "APPROVED" && r.sharedContact ? (
        <p className="mt-3 text-sm text-muted">
          You shared: <span className="font-medium text-ink">{r.sharedContact}</span>
        </p>
      ) : null}

      {r.status === "PENDING" ? (
        <div className="mt-4 space-y-3">
          {approving ? (
            <div className="space-y-3 rounded-xl border border-line p-4">
              <Field
                label="What should they use to reach you?"
                hint="For example an email address, a phone number or an Instagram handle. Only this person will see it, and you cannot take it back once shared."
              >
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  maxLength={200}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy || contact.trim().length < 3} onClick={() => run("approve", { sharedContact: contact })}>
                  {busy ? "Sharing..." : "Share and approve"}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setApproving(false)}>
                  Back
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => setApproving(true)}>
                Approve
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => run("decline")}>
                Decline
              </Button>
            </div>
          )}
          {error ? <Notice>{error}</Notice> : null}
        </div>
      ) : null}
    </Card>
  );
}

function SentCard({ request: r, onChanged }: { request: SentRequest; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    setError("");
    setBusy(true);
    try {
      await api(`/api/contact-requests/${r.id}/cancel`, { method: "POST" });
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-lg font-semibold">
            <Link href={`/users/${r.targetId}`} className="hover:underline">
              {r.targetName}
            </Link>
          </h3>
          <StatusChip status={r.status} />
        </div>
        <span className="text-xs text-muted">{when(r.createdAt)}</span>
      </div>
      <Details introduction={r.introduction} fromLocation={r.fromLocation} message={r.message} />

      {r.status === "APPROVED" && r.sharedContact ? (
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Their contact details</p>
          <p className="mt-1 whitespace-pre-line rounded-lg bg-leaf-soft px-3 py-2 text-sm font-medium text-leaf">
            {r.sharedContact}
          </p>
          <p className="mt-1 text-xs text-muted">Only you can see this.</p>
        </div>
      ) : null}

      {r.status === "PENDING" ? (
        <div className="mt-4 space-y-3">
          <Button variant="secondary" disabled={busy} onClick={withdraw}>
            Withdraw request
          </Button>
          {error ? <Notice>{error}</Notice> : null}
        </div>
      ) : null}
    </Card>
  );
}

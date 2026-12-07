import type { SessionView } from "@/lib/db/practice-sessions";

/** The JSON shape every practice-session endpoint returns for a session. */
export function sessionJson(session: SessionView) {
  return {
    id: session.id,
    state: session.state,
    startedAt: session.startedAt,
    stoppedAt: session.stoppedAt,
    expiresAt: session.expiresAt,
    durationSeconds: session.durationSeconds,
  };
}

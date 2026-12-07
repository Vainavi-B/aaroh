// The browser may send a small on-device summary of microphone activity.
// It is only a "verified" badge signal and NEVER decides a streak, so a summary
// that does not add up against the server's own clock is simply dropped.

export type MicSummary = {
  activeSeconds: number;
  totalSeconds: number;
  activePct: number;
};

const TOLERANCE_SECONDS = 5;

export function sanitizeMicSummary(
  summary: MicSummary | undefined,
  serverDurationSeconds: number,
): MicSummary | null {
  if (!summary) return null;
  if (summary.activeSeconds > summary.totalSeconds) return null;
  if (summary.totalSeconds > serverDurationSeconds + TOLERANCE_SECONDS) return null;
  return summary;
}

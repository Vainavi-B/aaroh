import { createHash } from "node:crypto";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

const failedAttemptsByKey = new Map<string, number[]>();
let nextCleanupAt = 0;

function createAttemptKey(ipAddress: string, email: string): string {
  return createHash("sha256")
    .update(ipAddress)
    .update("\0")
    .update(email)
    .digest("hex");
}

function cleanupExpiredKeys(now: number): void {
  if (now < nextCleanupAt) {
    return;
  }

  const cutoff = now - WINDOW_MS;

  for (const [key, timestamps] of failedAttemptsByKey) {
    if (timestamps[timestamps.length - 1] <= cutoff) {
      failedAttemptsByKey.delete(key);
    }
  }

  nextCleanupAt = now + CLEANUP_INTERVAL_MS;
}

function getRecentAttempts(key: string, now: number): number[] {
  const cutoff = now - WINDOW_MS;
  const recentAttempts = (failedAttemptsByKey.get(key) ?? []).filter(
    (timestamp) => timestamp > cutoff,
  );

  if (recentAttempts.length === 0) {
    failedAttemptsByKey.delete(key);
  } else {
    failedAttemptsByKey.set(key, recentAttempts);
  }

  return recentAttempts;
}

export function getClientIpAddress(request: Request): string {
  const forwardedIp = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    .trim();

  return (
    forwardedIp ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export function checkLoginRateLimit(
  ipAddress: string,
  email: string,
  now = Date.now(),
): { limited: boolean; retryAfterSeconds: number } {
  cleanupExpiredKeys(now);

  const attempts = getRecentAttempts(createAttemptKey(ipAddress, email), now);
  const limited = attempts.length >= MAX_FAILED_ATTEMPTS;

  return {
    limited,
    retryAfterSeconds: limited
      ? Math.max(
          1,
          Math.ceil((attempts[0] + WINDOW_MS - now) / 1000),
        )
      : 0,
  };
}

export function recordFailedLogin(
  ipAddress: string,
  email: string,
  now = Date.now(),
): void {
  cleanupExpiredKeys(now);

  const key = createAttemptKey(ipAddress, email);
  const attempts = getRecentAttempts(key, now);

  if (attempts.length < MAX_FAILED_ATTEMPTS) {
    attempts.push(now);
    failedAttemptsByKey.set(key, attempts);
  }
}

export function clearFailedLogins(ipAddress: string, email: string): void {
  failedAttemptsByKey.delete(createAttemptKey(ipAddress, email));
}

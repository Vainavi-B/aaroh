import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkLoginRateLimit,
  clearFailedLogins,
  recordFailedLogin,
} from "../../../lib/auth/login-rate-limit";

describe("login rate limiter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("limits the sixth failure and releases the limit after 15 minutes", () => {
    const ipAddress = "192.0.2.10";
    const email = `rate-limit-${randomUUID()}@example.com`;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(checkLoginRateLimit(ipAddress, email).limited).toBe(false);
      recordFailedLogin(ipAddress, email);
    }

    expect(checkLoginRateLimit(ipAddress, email)).toEqual({
      limited: true,
      retryAfterSeconds: 900,
    });

    vi.advanceTimersByTime(15 * 60 * 1000);
    expect(checkLoginRateLimit(ipAddress, email)).toEqual({
      limited: false,
      retryAfterSeconds: 0,
    });
  });

  it("clears the failed-attempt bucket after a successful login", () => {
    const ipAddress = "192.0.2.11";
    const email = `clear-limit-${randomUUID()}@example.com`;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      recordFailedLogin(ipAddress, email);
    }
    expect(checkLoginRateLimit(ipAddress, email).limited).toBe(true);

    clearFailedLogins(ipAddress, email);
    expect(checkLoginRateLimit(ipAddress, email)).toEqual({
      limited: false,
      retryAfterSeconds: 0,
    });
  });
});

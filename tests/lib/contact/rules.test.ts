import { describe, expect, it } from "vitest";
import {
  canCreateRequest,
  createRefusalMessage,
  DECLINE_COOLDOWN_DAYS,
  decideResponse,
  MAX_PENDING_SENT,
  REFUSAL_STATUS,
  type PastRequest,
} from "../../../lib/contact/rules";

const NOW = new Date("2026-12-10T10:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

const base = {
  requesterId: "a",
  targetId: "b",
  targetExists: true,
  targetIsPublic: true,
  past: [] as PastRequest[],
  pendingSent: 0,
  now: NOW,
};

describe("canCreateRequest", () => {
  it("allows a first request to a public musician", () => expect(canCreateRequest(base)).toEqual({ ok: true }));
  it("refuses a request to yourself", () =>
    expect(canCreateRequest({ ...base, targetId: "a" })).toEqual({ ok: false, reason: "self" }));
  it("treats a private profile and a missing user the same way", () => {
    expect(canCreateRequest({ ...base, targetIsPublic: false })).toEqual({ ok: false, reason: "not_available" });
    expect(canCreateRequest({ ...base, targetExists: false })).toEqual({ ok: false, reason: "not_available" });
  });
  it("blocks a second request while one is pending", () =>
    expect(canCreateRequest({ ...base, past: [{ status: "PENDING", respondedAt: null, createdAt: daysAgo(1) }] })).toEqual({
      ok: false,
      reason: "already_pending",
    }));
  it("blocks a new request after an approval", () =>
    expect(canCreateRequest({ ...base, past: [{ status: "APPROVED", respondedAt: daysAgo(2), createdAt: daysAgo(3) }] })).toEqual({
      ok: false,
      reason: "already_approved",
    }));
  it("makes you wait after a decline, then allows it", () => {
    const declined = (days: number): PastRequest => ({ status: "DECLINED", respondedAt: daysAgo(days), createdAt: daysAgo(days + 1) });
    expect(canCreateRequest({ ...base, past: [declined(6)] })).toEqual({ ok: false, reason: "declined_recently" });
    expect(canCreateRequest({ ...base, past: [declined(DECLINE_COOLDOWN_DAYS)] })).toEqual({ ok: true });
    expect(canCreateRequest({ ...base, past: [declined(30)] })).toEqual({ ok: true });
  });
  it("uses the latest decline when there are several", () =>
    expect(
      canCreateRequest({
        ...base,
        past: [
          { status: "DECLINED", respondedAt: daysAgo(40), createdAt: daysAgo(41) },
          { status: "DECLINED", respondedAt: daysAgo(2), createdAt: daysAgo(3) },
        ],
      }),
    ).toEqual({ ok: false, reason: "declined_recently" }));
  it("does not hold a withdrawn request against you", () =>
    expect(canCreateRequest({ ...base, past: [{ status: "CANCELLED", respondedAt: daysAgo(1), createdAt: daysAgo(2) }] })).toEqual({ ok: true }));
  it("limits how many requests can wait at once", () => {
    expect(canCreateRequest({ ...base, pendingSent: MAX_PENDING_SENT - 1 })).toEqual({ ok: true });
    expect(canCreateRequest({ ...base, pendingSent: MAX_PENDING_SENT })).toEqual({ ok: false, reason: "too_many_pending" });
  });
  it("every refusal has a message and an HTTP status", () => {
    for (const reason of Object.keys(REFUSAL_STATUS) as Array<keyof typeof REFUSAL_STATUS>) {
      expect(createRefusalMessage(reason).length).toBeGreaterThan(10);
      expect(REFUSAL_STATUS[reason]).toBeGreaterThanOrEqual(400);
    }
  });
});

describe("decideResponse", () => {
  const request = { requesterId: "a", targetId: "b", status: "PENDING" as const };
  it("lets the target approve or decline a pending request", () => {
    expect(decideResponse({ ...request, userId: "b", action: "approve" })).toEqual({ ok: true, next: "APPROVED" });
    expect(decideResponse({ ...request, userId: "b", action: "decline" })).toEqual({ ok: true, next: "DECLINED" });
  });
  it("lets the requester withdraw a pending request", () =>
    expect(decideResponse({ ...request, userId: "a", action: "cancel" })).toEqual({ ok: true, next: "CANCELLED" }));
  it("does not let the requester approve their own request", () => {
    expect(decideResponse({ ...request, userId: "a", action: "approve" })).toEqual({ ok: false, reason: "not_found" });
    expect(decideResponse({ ...request, userId: "a", action: "decline" })).toEqual({ ok: false, reason: "not_found" });
  });
  it("does not let the target withdraw someone else's request", () =>
    expect(decideResponse({ ...request, userId: "b", action: "cancel" })).toEqual({ ok: false, reason: "not_found" }));
  it("answers not_found for a stranger, whatever they try", () => {
    for (const action of ["approve", "decline", "cancel"] as const) {
      expect(decideResponse({ ...request, userId: "z", action })).toEqual({ ok: false, reason: "not_found" });
    }
  });
  it("only a pending request can be answered or withdrawn", () => {
    for (const status of ["APPROVED", "DECLINED", "CANCELLED"] as const) {
      expect(decideResponse({ ...request, status, userId: "b", action: "approve" })).toEqual({ ok: false, reason: "not_pending" });
      expect(decideResponse({ ...request, status, userId: "a", action: "cancel" })).toEqual({ ok: false, reason: "not_pending" });
    }
  });
});

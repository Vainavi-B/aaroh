import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_SECONDS,
  computeDurationSeconds,
  decideStop,
  isTooOld,
  nextState,
  qualifies,
} from "../../../lib/practice/session-state";

const t = (iso: string) => new Date(iso);

describe("nextState", () => {
  it("CREATED + START -> RUNNING", () =>
    expect(nextState("CREATED", "START")).toBe("RUNNING"));
  it("RUNNING + STOP -> STOPPED", () =>
    expect(nextState("RUNNING", "STOP")).toBe("STOPPED"));
  it("RUNNING + EXPIRE -> EXPIRED", () =>
    expect(nextState("RUNNING", "EXPIRE")).toBe("EXPIRED"));
  it("cannot START twice", () =>
    expect(nextState("RUNNING", "START")).toBeNull());
  it("STOPPED is terminal", () => {
    expect(nextState("STOPPED", "START")).toBeNull();
    expect(nextState("STOPPED", "STOP")).toBeNull();
    expect(nextState("STOPPED", "EXPIRE")).toBeNull();
  });
  it("EXPIRED is terminal", () => {
    expect(nextState("EXPIRED", "STOP")).toBeNull();
    expect(nextState("EXPIRED", "START")).toBeNull();
  });
});

describe("computeDurationSeconds", () => {
  it("rounds down to whole seconds", () =>
    expect(
      computeDurationSeconds(t("2026-12-07T10:00:00.000Z"), t("2026-12-07T10:00:59.999Z")),
    ).toBe(59));
  it("is never negative", () =>
    expect(
      computeDurationSeconds(t("2026-12-07T10:00:10Z"), t("2026-12-07T10:00:00Z")),
    ).toBe(0));
  it("is capped at the maximum", () =>
    expect(
      computeDurationSeconds(t("2026-12-07T00:00:00Z"), t("2026-12-07T23:00:00Z")),
    ).toBe(MAX_SESSION_SECONDS));
});

describe("qualifies", () => {
  it("59 seconds does not count", () => expect(qualifies(59)).toBe(false));
  it("60 seconds counts", () => expect(qualifies(60)).toBe(true));
});

describe("isTooOld", () => {
  it("false just under 4 hours", () =>
    expect(isTooOld(t("2026-12-07T00:00:00Z"), t("2026-12-07T03:59:59Z"))).toBe(false));
  it("true at exactly 4 hours", () =>
    expect(isTooOld(t("2026-12-07T00:00:00Z"), t("2026-12-07T04:00:00Z"))).toBe(true));
});

describe("decideStop", () => {
  const start = t("2026-12-07T10:00:00Z");
  it("stops a fresh RUNNING session and measures it", () =>
    expect(decideStop("RUNNING", start, t("2026-12-07T10:25:00Z"))).toEqual({
      kind: "stop",
      durationSeconds: 1500,
    }));
  it("is idempotent on STOPPED", () =>
    expect(decideStop("STOPPED", start, t("2026-12-07T11:00:00Z")).kind).toBe(
      "already_stopped",
    ));
  it("EXPIRED stays expired", () =>
    expect(decideStop("EXPIRED", start, t("2026-12-07T11:00:00Z")).kind).toBe("expired"));
  it("RUNNING for over 4 hours is expired", () =>
    expect(decideStop("RUNNING", start, t("2026-12-07T14:00:01Z")).kind).toBe("expired"));
  it("CREATED cannot be stopped", () =>
    expect(decideStop("CREATED", start, t("2026-12-07T10:05:00Z")).kind).toBe("illegal"));
});

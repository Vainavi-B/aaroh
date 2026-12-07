import { describe, expect, it } from "vitest";
import {
  idempotencyKeySchema,
  sessionIdSchema,
  stopSessionSchema,
} from "../../../lib/validation/practice";

describe("idempotencyKeySchema", () => {
  it("accepts a normal key", () =>
    expect(idempotencyKeySchema.safeParse("start-1234abcd").success).toBe(true));
  it("rejects short keys", () =>
    expect(idempotencyKeySchema.safeParse("abc").success).toBe(false));
  it("rejects spaces and odd characters", () =>
    expect(idempotencyKeySchema.safeParse("has space in it!").success).toBe(false));
  it("rejects keys over 100 characters", () =>
    expect(idempotencyKeySchema.safeParse("a".repeat(101)).success).toBe(false));
});

describe("sessionIdSchema", () => {
  it("accepts a UUID", () =>
    expect(sessionIdSchema.safeParse("b34266dd-d2bc-43cb-9976-e8e0417eb9d1").success).toBe(true));
  it("rejects other strings", () =>
    expect(sessionIdSchema.safeParse("not-a-uuid").success).toBe(false));
});

describe("stopSessionSchema", () => {
  it("accepts an empty body", () =>
    expect(stopSessionSchema.safeParse({}).success).toBe(true));
  it("accepts a valid mic summary", () =>
    expect(
      stopSessionSchema.safeParse({
        micSummary: { activeSeconds: 10, totalSeconds: 20, activePct: 50 },
      }).success,
    ).toBe(true));
  it("rejects activePct above 100", () =>
    expect(
      stopSessionSchema.safeParse({
        micSummary: { activeSeconds: 10, totalSeconds: 20, activePct: 150 },
      }).success,
    ).toBe(false));
  it("rejects unknown fields", () =>
    expect(stopSessionSchema.safeParse({ hack: true }).success).toBe(false));
});

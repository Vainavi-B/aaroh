import { MAX_SESSION_SECONDS } from "../practice/session-state";
import { z } from "zod";

/** Client-chosen key that makes "start" safe to retry. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9._-]{8,100}$/);

export const sessionIdSchema = z.uuid();

export const micSummarySchema = z.strictObject({
  activeSeconds: z.number().int().min(0).max(MAX_SESSION_SECONDS),
  totalSeconds: z.number().int().min(0).max(MAX_SESSION_SECONDS),
  activePct: z.number().min(0).max(100),
});

export const stopSessionSchema = z.strictObject({
  micSummary: micSummarySchema.optional(),
});

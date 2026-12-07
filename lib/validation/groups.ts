import { z } from "zod";

export const timezoneSchema = z.string().trim().refine(
  (timezone) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Timezone must be a valid IANA timezone." },
);

export const groupNameSchema = z.string().trim().min(1).max(60);
export const groupIdSchema = z.uuid();
export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-KM-NP-Z2-9]{8}$/, {
    message: "Invite code must contain 8 valid characters.",
  });

export const createGroupSchema = z.object({
  name: groupNameSchema,
  timezone: timezoneSchema.optional(),
  dailyGoalMinutes: z.number().int().min(1).max(240).optional(),
  graceMinutes: z.number().int().min(0).max(360).optional(),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const joinByInviteCodeSchema = z.object({
  inviteCode: inviteCodeSchema,
});

export const transferOwnershipSchema = z.object({
  newOwnerId: z.uuid(),
});

export const removeMemberSchema = z.object({
  reason: z.string().trim().min(3).max(200),
});

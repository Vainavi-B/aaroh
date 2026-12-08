import { z } from "zod";

/** Who you are, where you are from, and why you are asking. Everything is required. */
export const createContactRequestSchema = z.strictObject({
  targetUserId: z.uuid(),
  introduction: z.string().trim().min(2, "Tell them who you are.").max(200, "Keep it under 200 characters."),
  fromLocation: z.string().trim().min(2, "Tell them where you are from.").max(80, "Keep it under 80 characters."),
  message: z
    .string()
    .trim()
    .min(10, "Write a line or two about why you want to connect.")
    .max(500, "Keep it under 500 characters."),
});

export type CreateContactRequestInput = z.infer<typeof createContactRequestSchema>;

/** What the approver chooses to share, for example an email address or a phone number. */
export const approveContactRequestSchema = z.strictObject({
  sharedContact: z
    .string()
    .trim()
    .min(3, "Enter how this person can reach you.")
    .max(200, "Keep it under 200 characters."),
});

export type ApproveContactRequestInput = z.infer<typeof approveContactRequestSchema>;

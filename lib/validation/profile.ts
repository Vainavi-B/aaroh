import { z } from "zod";
import { nameSchema } from "./auth";
import { MAX_TAG_LENGTH, MAX_TAGS } from "../profile/tags";
import { MAX_GRACE_MINUTES } from "../practice/goals";

const tagList = z
  .array(z.string().trim().min(1).max(MAX_TAG_LENGTH))
  .max(MAX_TAGS);

/** The whole editable profile. Every field is sent every time (full replace). */
export const updateProfileSchema = z.strictObject({
  name: nameSchema,
  locality: z.string().trim().max(80),
  instruments: tagList,
  genres: tagList,
  experienceYears: z.number().int().min(0).max(80).nullable(),
  bio: z.string().trim().max(400),
  openToTeaching: z.boolean(),
  isPublic: z.boolean(),
  /** Personal grace window in minutes after midnight (0 to 360). */
  graceMinutes: z.number().int().min(0).max(MAX_GRACE_MINUTES),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

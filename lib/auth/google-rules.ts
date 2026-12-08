// Pure rules for "Sign in with Google". No network and no database here, so
// they are easy to test. The network and database parts live in
// lib/auth/google.ts and the two route handlers.

import { emailSchema } from "../validation/auth";

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
};

const MAX_NAME_LENGTH = 60;

/**
 * Turns the verified claims of a Google ID token into the few facts Aaroh
 * needs. Returns null unless Google says the email address is verified: an
 * unverified address proves nothing about who owns it.
 */
export function parseGoogleProfile(
  claims: Record<string, unknown>,
): GoogleProfile | null {
  const { sub, email, email_verified: emailVerified, name } = claims;

  if (typeof sub !== "string" || sub.length === 0) return null;
  if (emailVerified !== true) return null;

  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedEmail.success) return null;

  const local = parsedEmail.data.split("@")[0] ?? "Musician";
  const displayName =
    typeof name === "string" && name.trim().length > 0 ? name.trim() : local;

  return {
    sub,
    email: parsedEmail.data,
    name: displayName.slice(0, MAX_NAME_LENGTH),
  };
}

export type GoogleSignInDecision = "login" | "create" | "email_taken";

/**
 * Decides what to do with a verified Google identity.
 *
 * - Known Google account: log in.
 * - Unknown Google account whose email already belongs to a password account:
 *   refuse. Nobody has proven they own that password account, and Aaroh does
 *   not verify emails at signup, so someone could have registered a victim's
 *   address in advance. Silently merging would hand that account to them.
 * - Otherwise: create a new account.
 */
export function decideGoogleSignIn(input: {
  existingByGoogleSub: boolean;
  existingByEmail: boolean;
}): GoogleSignInDecision {
  if (input.existingByGoogleSub) return "login";
  if (input.existingByEmail) return "email_taken";
  return "create";
}

export const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  google_unavailable: "Google sign-in is not available right now.",
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in failed. Please try again.",
  google_unverified:
    "Google could not confirm that email address, so we cannot use it.",
  google_email_taken:
    "An account with this email already exists. Log in with your password instead.",
};

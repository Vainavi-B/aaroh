import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  clearOAuthCookie,
  createSessionCookie,
  OAUTH_COOKIE_NAME,
} from "@/lib/auth/cookie";
import {
  exchangeCodeForIdToken,
  getBaseUrl,
  getGoogleConfig,
  safeEqual,
  verifyGoogleIdToken,
  verifyOAuthState,
} from "@/lib/auth/google";
import { decideGoogleSignIn } from "@/lib/auth/google-rules";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import { getRequestId } from "@/lib/logging/request-id";

export const runtime = "nodejs";

// Step 2: Google sends the browser back here with a one-time code.
export async function GET(request: NextRequest) {
  const requestLogger = logger.child({ requestId: getRequestId(request) });
  const baseUrl = getBaseUrl(request);

  function redirectTo(path: string, sessionCookie?: string) {
    const response = NextResponse.redirect(new URL(path, baseUrl), 303);
    response.headers.append("set-cookie", clearOAuthCookie());
    if (sessionCookie) response.headers.append("set-cookie", sessionCookie);
    return response;
  }

  function fail(code: string, reason: string) {
    requestLogger.warn({ event: "google_login_failed", reason }, "google_login_failed");
    return redirectTo(`/login?error=${code}`);
  }

  const config = getGoogleConfig(baseUrl);
  if (!config) return fail("google_unavailable", "not_configured");

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return fail("google_cancelled", "denied_at_google");

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) return fail("google_failed", "missing_parameters");

  const cookie = request.cookies.get(OAUTH_COOKIE_NAME)?.value;
  const saved = cookie ? await verifyOAuthState(cookie) : null;
  if (!saved || !safeEqual(saved.state, state)) {
    return fail("google_failed", "state_mismatch");
  }

  let profile;
  try {
    const idToken = await exchangeCodeForIdToken(config, code, saved.verifier);
    profile = await verifyGoogleIdToken(idToken, config, saved.nonce);
  } catch (error) {
    return fail(
      "google_failed",
      error instanceof Error ? error.name : "unknown_error",
    );
  }
  if (!profile) return fail("google_unverified", "profile_rejected");

  try {
    const [bySub, byEmail] = await Promise.all([
      prisma.user.findUnique({
        where: { googleSub: profile.sub },
        select: { id: true },
      }),
      prisma.user.findUnique({
        where: { email: profile.email },
        select: { id: true },
      }),
    ]);

    const decision = decideGoogleSignIn({
      existingByGoogleSub: bySub !== null,
      existingByEmail: byEmail !== null,
    });

    if (decision === "email_taken") {
      return fail("google_email_taken", "email_has_password_account");
    }

    let userId: string;
    if (decision === "login" && bySub) {
      userId = bySub.id;
    } else {
      // Google accounts get a random password nobody knows, so the
      // password login can never be used on them.
      const created = await prisma.user.create({
        data: {
          email: profile.email,
          googleSub: profile.sub,
          name: profile.name,
          passwordHash: await hashPassword(randomBytes(32).toString("hex")),
        },
        select: { id: true },
      });
      userId = created.id;
    }

    const token = await createSessionToken(userId);
    requestLogger.info(
      {
        event: decision === "login" ? "google_login_success" : "google_signup_success",
        userId,
      },
      decision === "login" ? "google_login_success" : "google_signup_success",
    );

    return redirectTo("/dashboard", createSessionCookie(token));
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail("google_failed", "duplicate_account");
    }
    requestLogger.error(
      {
        event: "google_login_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "google_login_error",
    );
    throw error;
  }
}

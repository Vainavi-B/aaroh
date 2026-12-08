import { NextResponse } from "next/server";
import { createOAuthCookie } from "@/lib/auth/cookie";
import {
  buildAuthorizationUrl,
  createPkcePair,
  getBaseUrl,
  getGoogleConfig,
  randomToken,
  signOAuthState,
} from "@/lib/auth/google";

export const runtime = "nodejs";

// Step 1: remember a random state, nonce and PKCE verifier in a signed,
// short-lived cookie, then send the browser to Google.
export async function GET(request: Request) {
  const baseUrl = getBaseUrl(request);
  const config = getGoogleConfig(baseUrl);

  if (!config) {
    return NextResponse.redirect(
      new URL("/login?error=google_unavailable", baseUrl),
      303,
    );
  }

  const state = randomToken();
  const nonce = randomToken();
  const { verifier, challenge } = createPkcePair();
  const cookie = await signOAuthState({ state, nonce, verifier });

  const response = NextResponse.redirect(
    buildAuthorizationUrl(config, { state, nonce, challenge }),
    303,
  );
  response.headers.append("set-cookie", createOAuthCookie(cookie));
  return response;
}

// Network side of "Sign in with Google": authorization-code flow with PKCE,
// a signed state cookie and ID-token verification against Google's keys.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, errors, jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { parseGoogleProfile, type GoogleProfile } from "./google-rules";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const OAUTH_PURPOSE = "google_oauth";

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

/** The public address of the app, used for redirects. Set APP_URL in production. */
export function getBaseUrl(request: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return new URL(request.url).origin;
}

/** Returns null when Google sign-in is not configured, so the feature switches off cleanly. */
export function getGoogleConfig(baseUrl: string): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  return {
    clientId,
    clientSecret,
    redirectUri: `${baseUrl}/api/auth/google/callback`,
  };
}

function stateKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters long.");
  }
  return new TextEncoder().encode(secret);
}

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64url");
}

export function randomToken(): string {
  return base64Url(randomBytes(32));
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomToken();
  const challenge = base64Url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export type OAuthState = { state: string; nonce: string; verifier: string };

export async function signOAuthState(value: OAuthState): Promise<string> {
  return new SignJWT({ purpose: OAUTH_PURPOSE, ...value })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(stateKey());
}

export async function verifyOAuthState(
  token: string,
): Promise<OAuthState | null> {
  try {
    const { payload } = await jwtVerify(token, stateKey(), {
      algorithms: ["HS256"],
    });
    const { purpose, state, nonce, verifier } = payload;
    if (
      purpose !== OAUTH_PURPOSE ||
      typeof state !== "string" ||
      typeof nonce !== "string" ||
      typeof verifier !== "string"
    ) {
      return null;
    }
    return { state, nonce, verifier };
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function buildAuthorizationUrl(
  config: GoogleConfig,
  values: { state: string; nonce: string; challenge: string },
): string {
  const url = new URL(AUTH_ENDPOINT);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", values.state);
  url.searchParams.set("nonce", values.nonce);
  url.searchParams.set("code_challenge", values.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

const tokenResponseSchema = z.object({ id_token: z.string().min(1) });

export async function exchangeCodeForIdToken(
  config: GoogleConfig,
  code: string,
  verifier: string,
): Promise<string> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Google token exchange failed with status ${response.status}`);
  }

  return tokenResponseSchema.parse(await response.json()).id_token;
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export async function verifyGoogleIdToken(
  idToken: string,
  config: GoogleConfig,
  expectedNonce: string,
): Promise<GoogleProfile | null> {
  jwks ??= createRemoteJWKSet(new URL(JWKS_URL));

  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: ISSUERS,
    audience: config.clientId,
  });

  if (typeof payload.nonce !== "string" || !safeEqual(payload.nonce, expectedNonce)) {
    return null;
  }

  return parseGoogleProfile(payload as Record<string, unknown>);
}

export const SESSION_COOKIE_NAME = "aaroh_session";

const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function serializeSessionCookie(value: string, maxAge: number): string {
  const attributes = [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (process.env.NODE_ENV === "production") {
    attributes.push("Secure");
  }

  return `${SESSION_COOKIE_NAME}=${value}; ${attributes.join("; ")}`;
}

export function createSessionCookie(token: string): string {
  return serializeSessionCookie(token, SESSION_MAX_AGE_SECONDS);
}

export function clearSessionCookie(): string {
  return serializeSessionCookie("", 0);
}

// Short-lived cookie that carries the Google sign-in state between the start
// and callback requests. It is signed, HttpOnly and expires after ten minutes.
export const OAUTH_COOKIE_NAME = "aaroh_google_oauth";

const OAUTH_MAX_AGE_SECONDS = 10 * 60;

function serializeOAuthCookie(value: string, maxAge: number): string {
  const attributes = [
    "Path=/api/auth/google",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (process.env.NODE_ENV === "production") {
    attributes.push("Secure");
  }

  return `${OAUTH_COOKIE_NAME}=${value}; ${attributes.join("; ")}`;
}

export function createOAuthCookie(value: string): string {
  return serializeOAuthCookie(value, OAUTH_MAX_AGE_SECONDS);
}

export function clearOAuthCookie(): string {
  return serializeOAuthCookie("", 0);
}

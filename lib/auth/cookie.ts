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

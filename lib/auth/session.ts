import "dotenv/config";
import { errors, jwtVerify, SignJWT } from "jose";

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET is required to create or verify session tokens.");
}

if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long.");
}

const jwtKey = new TextEncoder().encode(jwtSecret);

export async function createSessionToken(userId: string): Promise<string> {
  if (!userId) {
    throw new Error("A user ID is required to create a session token.");
  }

  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setExpirationTime("7d")
    .sign(jwtKey);
}

export async function verifySessionToken(
  token: string,
): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: ["HS256"],
    });

    const hasUnexpectedClaim = Object.keys(payload).some(
      (claim) => claim !== "sub" && claim !== "exp",
    );

    if (
      hasUnexpectedClaim ||
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    return payload.sub;
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      return null;
    }

    throw error;
  }
}

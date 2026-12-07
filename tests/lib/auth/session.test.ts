import { SignJWT, decodeJwt } from "jose";
import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  verifySessionToken,
} from "../../../lib/auth/session";

function getTestKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("The Vitest config must provide JWT_SECRET.");
  }

  return new TextEncoder().encode(secret);
}

describe("session token helpers", () => {
  it("signs a seven-day token containing only the user subject", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken("user-123");
    const payload = decodeJwt(token);

    expect(payload.sub).toBe("user-123");
    expect(Object.keys(payload).sort()).toEqual(["exp", "sub"]);
    expect(payload.exp).toBeGreaterThan(now + 6 * 24 * 60 * 60);
    expect(payload.exp).toBeLessThan(now + 8 * 24 * 60 * 60);
    await expect(verifySessionToken(token)).resolves.toBe("user-123");
  });

  it("returns null for malformed or tampered tokens", async () => {
    const token = await createSessionToken("user-123");
    const [header, payload, signature] = token.split(".");
    const changedSignature = `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;

    await expect(verifySessionToken("not-a-jwt")).resolves.toBeNull();
    await expect(
      verifySessionToken(`${header}.${payload}.${changedSignature}`),
    ).resolves.toBeNull();
  });

  it("returns null for expired tokens", async () => {
    const expiredToken = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-123")
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1)
      .sign(getTestKey());

    await expect(verifySessionToken(expiredToken)).resolves.toBeNull();
  });
});

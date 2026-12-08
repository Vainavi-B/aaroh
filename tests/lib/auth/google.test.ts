import { describe, expect, it } from "vitest";
import {
  createPkcePair,
  getGoogleConfig,
  safeEqual,
  signOAuthState,
  verifyOAuthState,
} from "../../../lib/auth/google";
import {
  decideGoogleSignIn,
  parseGoogleProfile,
} from "../../../lib/auth/google-rules";
import { createSessionToken } from "../../../lib/auth/session";

describe("parseGoogleProfile", () => {
  const claims = {
    sub: "1234567890",
    email: "  Meera@Gmail.com ",
    email_verified: true,
    name: "Meera Iyer",
  };

  it("normalises the email and keeps the name", () => {
    expect(parseGoogleProfile(claims)).toEqual({
      sub: "1234567890",
      email: "meera@gmail.com",
      name: "Meera Iyer",
    });
  });

  it("rejects an unverified email", () => {
    expect(parseGoogleProfile({ ...claims, email_verified: false })).toBeNull();
    expect(parseGoogleProfile({ ...claims, email_verified: "true" })).toBeNull();
  });

  it("rejects a missing subject or a malformed email", () => {
    expect(parseGoogleProfile({ ...claims, sub: "" })).toBeNull();
    expect(parseGoogleProfile({ ...claims, email: "nope" })).toBeNull();
    expect(parseGoogleProfile({ ...claims, email: undefined })).toBeNull();
  });

  it("falls back to the email name and caps long names", () => {
    expect(parseGoogleProfile({ ...claims, name: undefined })?.name).toBe("meera");
    expect(parseGoogleProfile({ ...claims, name: "x".repeat(200) })?.name).toHaveLength(60);
  });
});

describe("decideGoogleSignIn", () => {
  it("logs in a known Google account", () => {
    expect(decideGoogleSignIn({ existingByGoogleSub: true, existingByEmail: true })).toBe("login");
  });

  it("refuses to merge into an existing password account", () => {
    expect(decideGoogleSignIn({ existingByGoogleSub: false, existingByEmail: true })).toBe("email_taken");
  });

  it("creates a new account otherwise", () => {
    expect(decideGoogleSignIn({ existingByGoogleSub: false, existingByEmail: false })).toBe("create");
  });
});

describe("oauth state cookie", () => {
  it("round-trips the state, nonce and verifier", async () => {
    const value = { state: "s", nonce: "n", verifier: "v" };
    expect(await verifyOAuthState(await signOAuthState(value))).toEqual(value);
  });

  it("rejects garbage and tokens made for another purpose", async () => {
    expect(await verifyOAuthState("not-a-token")).toBeNull();
    expect(await verifyOAuthState(await createSessionToken("user-1"))).toBeNull();
  });
});

describe("helpers", () => {
  it("builds a PKCE pair whose challenge differs from the verifier", () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).not.toBe(verifier);
  });

  it("compares strings safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("switches off when credentials are missing", () => {
    const old = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET };
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(getGoogleConfig("https://example.com")).toBeNull();
    process.env.GOOGLE_CLIENT_ID = "id";
    process.env.GOOGLE_CLIENT_SECRET = "secret";
    expect(getGoogleConfig("https://example.com")?.redirectUri).toBe(
      "https://example.com/api/auth/google/callback",
    );
    if (old.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = old.id;
    if (old.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = old.secret;
  });
});

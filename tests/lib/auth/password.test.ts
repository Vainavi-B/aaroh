import { describe, expect, it } from "vitest";
import {
  getDummyPasswordHash,
  hashPassword,
  verifyPassword,
} from "../../../lib/auth/password";

describe("password helpers", () => {
  it("hashes passwords with cost 12 and verifies the correct password", async () => {
    const password = "Practice, one bar at a time!";
    const passwordHash = await hashPassword(password);

    expect(passwordHash).toMatch(/^\$2[ab]\$12\$/);
    expect(passwordHash).not.toContain(password);
    await expect(verifyPassword(password, passwordHash)).resolves.toBe(true);
    await expect(
      verifyPassword("a different password", passwordHash),
    ).resolves.toBe(false);
  });

  it("accepts exactly 72 UTF-8 bytes and rejects longer passwords", async () => {
    const atLimit = "é".repeat(36);
    const tooLong = "é".repeat(37);
    expect(Buffer.byteLength(atLimit, "utf8")).toBe(72);
    expect(Buffer.byteLength(tooLong, "utf8")).toBe(74);

    const passwordHash = await hashPassword(atLimit);
    await expect(verifyPassword(atLimit, passwordHash)).resolves.toBe(true);
    await expect(hashPassword(tooLong)).rejects.toThrow(
      "at most 72 bytes",
    );
    await expect(verifyPassword(tooLong, passwordHash)).resolves.toBe(false);
  });

  it("provides a cost-12 dummy hash for unknown-account comparisons", async () => {
    const dummyHash = getDummyPasswordHash();

    expect(dummyHash).toMatch(/^\$2[ab]\$12\$/);
    await expect(
      verifyPassword("a candidate password", dummyHash),
    ).resolves.toBe(false);
  });
});

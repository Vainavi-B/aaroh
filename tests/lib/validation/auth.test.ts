import { describe, expect, it } from "vitest";
import {
  emailSchema,
  loginSchema,
  nameSchema,
  passwordSchema,
  signupSchema,
} from "../../../lib/validation/auth";

describe("auth validation schemas", () => {
  it("normalizes email and rejects invalid addresses", () => {
    expect(emailSchema.parse("  Musician@Example.COM  ")).toBe(
      "musician@example.com",
    );
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("enforces the password length in UTF-8 bytes", () => {
    const atLimit = "é".repeat(36);
    const tooLong = "é".repeat(37);

    expect(Buffer.byteLength(atLimit, "utf8")).toBe(72);
    expect(passwordSchema.safeParse(atLimit).success).toBe(true);

    const result = passwordSchema.safeParse(tooLong);
    expect(Buffer.byteLength(tooLong, "utf8")).toBe(74);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("72 bytes");
    }

    expect(passwordSchema.safeParse("short").success).toBe(false);
  });

  it("trims names and enforces the 1-to-60 character range", () => {
    expect(nameSchema.parse("  Aaroh  ")).toBe("Aaroh");
    expect(nameSchema.safeParse("   ").success).toBe(false);
    expect(nameSchema.safeParse("a".repeat(61)).success).toBe(false);
  });

  it("composes the signup and login input schemas", () => {
    expect(
      signupSchema.parse({
        email: "  User@Example.com ",
        password: "password123",
        name: "  Riya  ",
      }),
    ).toEqual({
      email: "user@example.com",
      password: "password123",
      name: "Riya",
    });

    expect(
      loginSchema.parse({
        email: " User@Example.com ",
        password: "password123",
      }),
    ).toEqual({ email: "user@example.com", password: "password123" });
  });
});

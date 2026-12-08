import { describe, expect, it } from "vitest";
import { approveContactRequestSchema, createContactRequestSchema } from "../../../lib/validation/contact";

const valid = {
  targetUserId: "3f2b8c1e-9d4a-4b6e-8a1f-2c5d7e9b0a11",
  introduction: "Veena student, 3rd year",
  fromLocation: "Coimbatore",
  message: "I would love to learn from you on weekends.",
};

describe("createContactRequestSchema", () => {
  it("accepts a complete request and trims the text", () => {
    const result = createContactRequestSchema.safeParse({ ...valid, introduction: "  Veena student  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.introduction).toBe("Veena student");
  });
  it("needs a real user id", () =>
    expect(createContactRequestSchema.safeParse({ ...valid, targetUserId: "abc" }).success).toBe(false));
  it.each(["introduction", "fromLocation", "message"])("requires %s", (field) =>
    expect(createContactRequestSchema.safeParse({ ...valid, [field]: "   " }).success).toBe(false));
  it("wants at least a line of reason", () =>
    expect(createContactRequestSchema.safeParse({ ...valid, message: "hi" }).success).toBe(false));
  it("limits the lengths", () => {
    expect(createContactRequestSchema.safeParse({ ...valid, introduction: "x".repeat(201) }).success).toBe(false);
    expect(createContactRequestSchema.safeParse({ ...valid, fromLocation: "x".repeat(81) }).success).toBe(false);
    expect(createContactRequestSchema.safeParse({ ...valid, message: "x".repeat(501) }).success).toBe(false);
  });
  it("rejects unknown fields, so nobody can set a status or an id", () => {
    expect(createContactRequestSchema.safeParse({ ...valid, status: "APPROVED" }).success).toBe(false);
    expect(createContactRequestSchema.safeParse({ ...valid, requesterId: "x" }).success).toBe(false);
  });
});

describe("approveContactRequestSchema", () => {
  it("accepts contact text", () =>
    expect(approveContactRequestSchema.safeParse({ sharedContact: "meera@example.com" }).success).toBe(true));
  it("rejects empty or tiny text and unknown fields", () => {
    expect(approveContactRequestSchema.safeParse({ sharedContact: "  " }).success).toBe(false);
    expect(approveContactRequestSchema.safeParse({ sharedContact: "ab" }).success).toBe(false);
    expect(approveContactRequestSchema.safeParse({ sharedContact: "x".repeat(201) }).success).toBe(false);
    expect(approveContactRequestSchema.safeParse({ sharedContact: "abc", extra: 1 }).success).toBe(false);
  });
});

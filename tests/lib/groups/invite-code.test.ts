import { describe, expect, it } from "vitest";
import { generateInviteCode } from "../../../lib/groups/invite-code";

describe("generateInviteCode", () => {
  it("generates eight characters from the unambiguous alphabet", () => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      expect(generateInviteCode()).toMatch(/^[A-HJ-KM-NP-Z2-9]{8}$/);
    }
  });
});

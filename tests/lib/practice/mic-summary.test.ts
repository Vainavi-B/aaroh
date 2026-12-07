import { describe, expect, it } from "vitest";
import { sanitizeMicSummary } from "../../../lib/practice/mic-summary";

const good = { activeSeconds: 1000, totalSeconds: 1500, activePct: 66 };

describe("sanitizeMicSummary", () => {
  it("returns null when no summary is sent", () =>
    expect(sanitizeMicSummary(undefined, 1500)).toBeNull());
  it("keeps a summary that matches the server clock", () =>
    expect(sanitizeMicSummary(good, 1500)).toEqual(good));
  it("allows a few seconds of tolerance", () =>
    expect(sanitizeMicSummary({ ...good, totalSeconds: 1504 }, 1500)).not.toBeNull());
  it("drops a summary longer than the real session", () =>
    expect(sanitizeMicSummary({ ...good, totalSeconds: 3000 }, 1500)).toBeNull());
  it("drops active time above total time", () =>
    expect(sanitizeMicSummary({ ...good, activeSeconds: 2000 }, 1500)).toBeNull());
});

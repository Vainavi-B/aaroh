import { describe, expect, it } from "vitest";
import { MAX_FREEZES, decidePurchase } from "../../../lib/streaks/wallet-rules";

describe("decidePurchase", () => {
  it("buys with exactly 50 points", () =>
    expect(decidePurchase(50, 0)).toEqual({ kind: "buy" }));
  it("refuses with 49 points and says how many are missing", () =>
    expect(decidePurchase(49, 0)).toEqual({ kind: "insufficient_points", missing: 1 }));
  it("refuses at the maximum of freezes even with plenty of points", () =>
    expect(decidePurchase(500, MAX_FREEZES)).toEqual({ kind: "at_max" }));
  it("allows the third freeze", () =>
    expect(decidePurchase(500, MAX_FREEZES - 1)).toEqual({ kind: "buy" }));
});

// Buying a freeze ("cheat day" token). Pure rules; the database layer applies them.

export const FREEZE_COST_POINTS = 50;
export const MAX_FREEZES = 3;

export type PurchaseDecision =
  | { kind: "buy" }
  | { kind: "insufficient_points"; missing: number }
  | { kind: "at_max" };

export function decidePurchase(points: number, freezes: number): PurchaseDecision {
  if (freezes >= MAX_FREEZES) return { kind: "at_max" };
  if (points < FREEZE_COST_POINTS) {
    return { kind: "insufficient_points", missing: FREEZE_COST_POINTS - points };
  }
  return { kind: "buy" };
}

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  FREEZE_COST_POINTS,
  decidePurchase,
} from "@/lib/streaks/wallet-rules";

type Tx = Prisma.TransactionClient;

export type Balances = { points: number; freezes: number };

/** Balance = sum of signed ledger rows. The ledger is append-only. */
export async function readBalances(
  db: Tx,
  userId: string,
): Promise<Balances> {
  const rows = await db.pointsFreezeLedger.groupBy({
    by: ["balanceType"],
    where: { userId },
    _sum: { amount: true },
  });
  const sum = (type: "POINTS" | "FREEZES") =>
    rows.find((row) => row.balanceType === type)?._sum.amount ?? 0;
  return { points: sum("POINTS"), freezes: sum("FREEZES") };
}

export type PurchaseResult =
  | { kind: "user_missing" }
  | { kind: "purchased"; balances: Balances }
  | { kind: "replayed"; balances: Balances }
  | { kind: "insufficient_points"; balances: Balances; missing: number }
  | { kind: "at_max"; balances: Balances };

export async function purchaseFreeze(
  userId: string,
  clientKey: string,
): Promise<PurchaseResult> {
  const base = `purchase:${userId}:${clientKey}`;

  return prisma.$transaction(async (tx) => {
    // Same rule as everywhere: lock the user row before reading balances.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "users" WHERE id = ${userId}::uuid FOR UPDATE
    `;
    if (locked.length === 0) {
      return { kind: "user_missing" };
    }

    const replay = await tx.pointsFreezeLedger.findUnique({
      where: { idempotencyKey: `${base}:points` },
      select: { id: true },
    });
    if (replay) {
      return { kind: "replayed", balances: await readBalances(tx, userId) };
    }

    const balances = await readBalances(tx, userId);
    const decision = decidePurchase(balances.points, balances.freezes);
    if (decision.kind === "at_max") {
      return { kind: "at_max", balances };
    }
    if (decision.kind === "insufficient_points") {
      return { kind: "insufficient_points", balances, missing: decision.missing };
    }

    // Two rows, one transaction: points go down, a freeze goes up.
    await tx.pointsFreezeLedger.createMany({
      data: [
        {
          userId,
          balanceType: "POINTS",
          entryType: "FREEZE_PURCHASE",
          amount: -FREEZE_COST_POINTS,
          idempotencyKey: `${base}:points`,
        },
        {
          userId,
          balanceType: "FREEZES",
          entryType: "FREEZE_PURCHASE",
          amount: 1,
          idempotencyKey: `${base}:freeze`,
        },
      ],
    });
    return {
      kind: "purchased",
      balances: {
        points: balances.points - FREEZE_COST_POINTS,
        freezes: balances.freezes + 1,
      },
    };
  });
}

# Streaks, freezes and day-close

## When a day is closed

A practice date D is finished once the group's CURRENT practice date has moved
past D (see `practiceDateFor`: group-local date of now minus grace). With the
default 180-minute grace in India, the 7th closes at 03:00 on the 8th.

## Who is judged

Only ACTIVE members whose group-local join date is earlier than D. A member who
joins on D is not judged for D. Members who left or were removed are not judged.

## Per-member outcome (lib/streaks/engine.ts)

| Outcome | When | Member streak |
| --- | --- | --- |
| QUALIFIED | stopped sessions on D reach the group's daily goal | +1 (best updated) |
| FROZEN | missed, but a freeze is available (or already applied to D) | kept, not increased |
| MISSED | missed with no freeze | reset to 0 (best kept); STREAK_BROKEN audit if it was above 0 |
| NOT_ELIGIBLE | joined on or after D | unchanged |

A freeze is spent automatically. Each use is one `FREEZES -1` ledger row with key
`freeze:{userId}:{groupId}:{date}` and `daily_progress.freeze_used = true`.

## Group outcome

- any MISSED: group streak resets to 0 (BREAK)
- nobody missed and at least one QUALIFIED: +1 (INCREMENT)
- nobody missed and everyone FROZEN: unchanged (HOLD)
- nobody eligible: unchanged (NONE)

## Idempotency and catch-up

`groups.last_closed_date` records the newest closed date. Re-running does
nothing for dates already closed; a group that was never closed is caught up
from its creation date, at most 31 days back. A freeze ledger key can only be
inserted once, so a retry can never spend a second freeze.

## Locking

User rows first (ascending id), then the group row, the same order every other
transaction uses. One transaction per group: a failure in one group is
recorded and does not stop the others.

## Buying a freeze

`POST /api/wallet/freezes` with an `Idempotency-Key`: 50 points, maximum 3
freezes held. Two ledger rows (`POINTS -50`, `FREEZES +1`) in one transaction.

## Calling the job

`POST /api/internal/day-close` with `Authorization: Bearer <DAY_CLOSE_SECRET>`.
Outside production a body `{"asOf":"<ISO time>"}` pretends it is that moment.

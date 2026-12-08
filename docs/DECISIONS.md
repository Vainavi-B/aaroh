# Decisions

## Practice date calculation

`practiceDate` is the calendar date, in the group's IANA timezone, of the
server-recorded `stoppedAt` time minus **the practising person's own**
`graceMinutes` (a setting on the user, 0-360, default 180). The server
subtracts the grace duration first, then converts the resulting instant to the
timezone. Browser time is not used. The solo streak uses the same rule with the
user's own timezone.

A practice can never be credited to a day that is already closed: if the
computed date is on or before the group's `lastClosedDate` (or the user's
`soloLastClosedDate`), it counts for the first day still open
(`firstOpenDate`).

## Fixed daily goal, personal grace, solo streak

- The daily goal is **30 minutes for everyone**, added up across the day's
  sessions (`lib/practice/goals.ts`). It is the same for every group and the
  solo streak, so nobody changes how long they play to fit a group. The old
  `groups.daily_goal_minutes` and `groups.grace_minutes` columns remain but are
  no longer read.
- Grace is **personal** and applies in every group. A group day closes only once
  every member's grace window for it is over, so day-close uses the longest
  grace among the group's active members (`longestGrace`).
- Every practice (at least one minute) feeds the **solo streak**, whether or
  not the person is in a group. `solo_progress` holds one row per user per day;
  `evaluateSoloDay` reuses the group member rules (qualified, frozen, missed),
  and the day-close job closes solo days too (`closeSoloDays`).
- Freezes protect solo streaks as well. Each streak (every group and the solo
  streak) is protected separately and spends its own freeze for a missed day.
  A solo goal day earns the same 10 points once (`award-solo:` ledger key), so a
  person with no group can still earn and buy a freeze. The cap of 3 freezes
  stops hoarding.
- Locking: solo close and practice stops lock only the user row, the same first
  lock group closing takes, and read freezes after locking, so two closes cannot
  spend the same freeze.

## Membership and day-close rules

- Day-close considers only memberships whose `joinedAt` is earlier than the
  start of the group-local date being evaluated.
- A user may have at most five active group memberships. Enforce this in both
  group-creation and membership-join transactions; each locks the user row
  before counting ACTIVE memberships.
- New groups default to PRIVATE visibility and the user's timezone. Names are
  trimmed and limited to 1-60 characters. The goal is fixed at 30 minutes and
  grace is a personal setting (0-360 minutes), not a group setting.
- Public groups can be viewed by any logged-in user. Private groups can be
  viewed only by ACTIVE members, and return 404 to other logged-in users.
  Invite codes are visible only to the owner.
- Invite codes are eight characters, generated with `crypto.randomInt` from
  an alphabet that excludes `0`, `O`, `1`, `I`, and `L`. Group creation retries
  unique-constraint collisions up to five times.
- Group creation commits the group, ACTIVE OWNER membership, and
  `GROUP_CREATED` audit entry together in one Prisma transaction.
- Joining by invite code accepts either visibility; joining by ID accepts only
  PUBLIC groups. Unknown invite codes and PRIVATE groups accessed by ID return
  the same 404 body.
- Group joining enforces at most 20 ACTIVE members per group. Join decisions
  reject a user removed by the owner; a self-left membership is reactivated
  with role MEMBER and a new `joinedAt`, clears removal fields, resets
  `currentStreak` and `lastQualifiedDate`, and preserves `longestStreak`.
- Every join transaction locks the user row first and the group row second.
  Keep this order for all join paths to prevent transactions from waiting on
  each other's rows in opposite order.
- A `MEMBER_JOINED` audit entry is written in the same transaction as a new
  membership or a reactivation. `joinedAt` is server time, so day-close does
  not count the member for a day that began before they joined.
- Owner-initiated removal records `removedById` and a non-empty
  `removedReason`; the database check requires a reason whenever a remover is
  recorded. Authorization must verify that the remover owns the group.
- A self-leave is represented by status `REMOVED` with `removedById = NULL`
  and `removedReason = NULL`; owner removal records the owner's ID and
  required reason. Join logic treats a null `removedById` as self-leave, so
  the member may rejoin; an owner-removed member cannot rejoin.
- Only an active non-owner MEMBER may leave. The active current owner cannot
  leave until ownership is transferred. A nonmember gets 404; an active
  non-owner attempting owner-only actions gets 403.
- Ownership transfer changes the group's `ownerId`, the old and new
  membership roles, and an `OWNERSHIP_TRANSFERRED` audit entry with the new
  owner as `targetUserId`, all in one transaction. The target must already be
  an ACTIVE member; transferring to the current owner returns 409.
- Member-list reads and membership mutations lock the acting user's row
  first, then the group row. Keeping this order consistent with join
  transactions avoids a cycle where concurrent transactions each hold a row
  the other needs. The group lock serializes competing leave, removal, and
  transfer requests; a repeated removal therefore returns 404 after the first
  request succeeds.
- `STREAK_BROKEN` audit entries identify the member who missed the day as
  `targetUserId`; the database requires a target for this action.

## Ledger rules

- Balances are the sum of signed ledger `amount` values by user and
  `balanceType`; ledger entries are append-only.
- A practice award uses the idempotency key
  `award:{userId}:{groupId}:{practiceDate}`.
- Applying a freeze to a date uses
  `freeze:{userId}:{groupId}:{date}`.
- Freeze purchases debit 50 points and credit one freeze, with a maximum
  balance of three freezes. The purchase transaction locks the user row first,
  then checks the points and freeze balance, and only then inserts its ledger
  entries. The application must give each ledger entry a unique idempotency
  key.

## Authentication rules

- Passwords use bcryptjs with cost factor 12. Password input must be at least
  eight characters and no more than 72 UTF-8 bytes.
- Session tokens use HS256 and expire after seven days. The only
  application-specific JWT claim is `sub` (the user ID); `exp` is present to
  enforce token expiry.
- `JWT_SECRET` must be configured and at least 32 characters long. Never log
  it, passwords, or password hashes.
- Failed logins are limited to five per IP/email pair in a rolling 15-minute
  window. The in-memory map is per server process and is not shared across
  restarts or instances; production needs a shared atomic store such as Redis.
- Only trust forwarded-IP headers when the deployment proxy strips client
  values and writes its own header.
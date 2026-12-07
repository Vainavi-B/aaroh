# DSA Map

## Day 1 infrastructure

- **Prisma singleton (`lib/db/prisma.ts`)**: a single reference cached on
  `globalThis` during development. Looking it up is O(1); reusing it prevents
  hot reloads from creating extra database connection pools.
- **Request ID (`lib/logging/request-id.ts`)**: validates at most 128
  characters from an incoming ID, so validation is O(n) with a fixed maximum.
  If it is absent or invalid, a UUID is generated.
- **Health query (`app/api/health/route.ts`)**: one fixed `SELECT 1` database
  round trip; it does not scan application tables or mutate data.

## Authentication helpers

- **Auth validation (`lib/validation/auth.ts`)**: trims and lowercases email,
  checks email format, and checks name/password rules. String scanning is
  O(n) in the submitted value; the password byte count is capped at 72.
- **Password hashing (`lib/auth/password.ts`)**: bcrypt uses a configurable
  cost exponent, fixed here at 12. Its work grows exponentially with the cost,
  intentionally making each hash/compare slower to hinder guessing.
- **Session token (`lib/auth/session.ts`)**: signing and verification process
  a short JWT and its signature; cost is linear in token length. Verification
  returns the user ID or `null` for invalid/expired tokens.
- **Login limiter (`lib/auth/login-rate-limit.ts`)**: a `Map` stores recent
  failure timestamps under a SHA-256 key derived from IP and normalized email.
  Looking up a key and filtering its at-most-five timestamps is O(1); sweeping
  stale keys is O(m) in the number of remembered IP/email pairs and runs at
  most once per minute.

## Groups

- **Group validation (`lib/validation/groups.ts`)**: Zod trims the name and
  checks bounded numeric settings. An IANA timezone check constructs an
  `Intl.DateTimeFormat`; invalid zones throw and are rejected. Work is bounded
  by the short input fields.
- **Invite codes (`lib/groups/invite-code.ts`)**: eight independent
  `crypto.randomInt` selections produce an eight-character code from an
  unambiguous alphabet. Generation is O(8), with unbiased character selection.
- **Group rules (`lib/groups/rules.ts`)**: keeps the active-group cap,
  active-member cap, collision retry bound, creation defaults, and pure join
  decision in a module with no Prisma or Next.js imports.
- **Group creation (`app/api/groups/route.ts`)**: a transaction locks one
  user's database row, counts ACTIVE memberships through the
  `[userId, status]` index, and atomically creates the group, owner membership,
  and audit record. The row lock serializes concurrent creates for that user.
- **Group reads (`app/api/groups/[id]/route.ts`)**: lists filter by the
  caller's ACTIVE memberships and sort newest first. Detail reads include at
  most the caller's matching ACTIVE membership to apply private visibility and
  owner-only invite-code rules.
- **Joining groups (`lib/db/group-joins.ts`)**: each transaction locks the
  user row and then the group row, counts ACTIVE memberships using the
  `[userId, status]` and `[groupId, status]` indexes, and atomically updates or
  creates the membership and audit entry. The row locks serialize joins that
  could otherwise race either cap.
- **Membership decisions (`lib/groups/rules.ts`)**: pure functions decide
  access to the member list, leaving, owner removal, and ownership transfer.
  Each check is constant time and has no Prisma or Next.js dependency.
- **Membership actions (`lib/db/group-member-actions.ts`)**: list/leave/
  transfer/remove operations run in Prisma transactions. Each locks the
  acting user's row and then the group row; the group lock serializes
  competing membership changes. Member listing selects only the name and
  required public membership fields, never email.
- **Membership routes (`app/api/groups/[id]/members/route.ts`, `leave/route.ts`,
  `transfer-ownership/route.ts`, and
  `members/[userId]/remove/route.ts`)**: handlers authenticate first, validate
  route/body input, translate pure decision outcomes into HTTP statuses, and
  log request-correlated events without logging removal reason text.
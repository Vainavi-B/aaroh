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
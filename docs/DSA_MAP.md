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
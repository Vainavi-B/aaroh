# Architecture

## Database and health endpoint

Next.js App Router route handlers receive HTTP requests and return Web
`Response` objects. `GET /api/health` runs on the Node.js runtime and executes
`SELECT 1` through the shared Prisma Client and PostgreSQL `pg` adapter. It
returns the process uptime and database status, using HTTP 503 when the
database check fails.

`lib/db/prisma.ts` creates the Prisma Client once per server process. During
development, it stores the instance on `globalThis` so Next.js hot reloads
reuse its PostgreSQL connection pool instead of opening a new pool each time.
Production uses the module-level instance.

Pino writes structured JSON logs. The request ID helper accepts a bounded,
validated `x-request-id` or generates a UUID; the health response returns the
same ID in its body and response header. The logger redacts common credential
and password fields, and the health handler logs only the error type rather
than database error details.
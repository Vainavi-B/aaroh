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

## Authentication primitives

`lib/validation/auth.ts` normalizes email addresses and validates signup/login
input, including bcrypt's 72-byte UTF-8 password limit. `lib/auth/password.ts`
hashes and verifies passwords with bcryptjs cost 12; bcrypt stores the salt and
cost alongside the resulting hash. It also exposes a fixed dummy hash for
unknown-account login comparisons.

`lib/auth/session.ts` signs and verifies HS256 JWTs with a seven-day expiry.
The only application claim is the user ID in `sub`; the standard `exp` claim
enforces expiry. The module requires `JWT_SECRET` to be at least 32 characters
when it is loaded.

`POST /api/auth/signup` validates and normalizes input, creates a bcrypt hash,
and relies on the database unique constraint to resolve email races.
`POST /api/auth/login` compares either the stored hash or a dummy hash and
returns the same 401 body for unknown email and wrong password. Successful
requests set the `aaroh_session` httpOnly cookie. Both handlers return a
correlation ID header and log events without email, password, or token values.
The login limiter is an in-memory sliding window; it is local-development
protection, not a distributed production rate limiter.

`GET /api/auth/me` calls `requireUser()`, which verifies the session cookie and
loads only the user's ID, email, name, and timezone from PostgreSQL. Missing,
invalid, expired, or orphaned tokens produce a 401. `POST /api/auth/logout`
expires the same cookie using the same path and security flags as login.

Next.js 16.5.0 names its pre-route convention `proxy.ts` (renamed from
`middleware`). Proxy checks are optional optimistic filters; the auth guide
recommends secure checks close to data access. This API currently needs no
Proxy: protected handlers call `requireUser()` directly, so no `proxy.ts` is
added.

## Groups

`POST /api/groups` validates the name, IANA timezone, limits, and visibility,
then creates the group, its ACTIVE OWNER membership, and a `GROUP_CREATED`
audit entry in one Prisma transaction. The transaction locks the user row
before counting ACTIVE memberships, enforcing the five-group cap across
concurrent creates. Invite codes are generated in `lib/groups/invite-code.ts`
and retried up to five times if the database reports a unique collision.

`GET /api/groups` lists only the caller's ACTIVE memberships, newest groups
first, with each membership role and the group's streak. `GET /api/groups/[id]`
allows any logged-in user to view PUBLIC groups; PRIVATE groups appear as 404
unless the caller is an ACTIVE member. The invite code is returned only to the
group owner.

`POST /api/groups/join` normalizes an invite code and joins the matching
PUBLIC or PRIVATE group. `POST /api/groups/[id]/join` joins only PUBLIC
groups; PRIVATE groups and unknown groups both return 404. Both use the shared
join transaction, which locks the user row before the group row, enforces the
five-group and 20-member limits, handles rejoining after a self-leave, and
writes `MEMBER_JOINED` atomically.

`GET /api/groups/[id]/members` returns active members' names, roles, join
times, and streaks only to an active member; nonmembers receive 404, and
member email addresses are never selected. `POST /api/groups/[id]/leave`
marks an active MEMBER as REMOVED and writes `MEMBER_LEFT`. Owners must first
transfer ownership.

`POST /api/groups/[id]/transfer-ownership` is restricted to the active current
owner. In one transaction it changes `groups.ownerId`, updates both membership
roles, and writes `OWNERSHIP_TRANSFERRED` with the new owner as
`targetUserId`. `POST /api/groups/[id]/members/[userId]/remove` is also
owner-only; it requires a trimmed 3-200 character reason and atomically marks
the target REMOVED and writes `MEMBER_REMOVED` with the target and reason.

These member operations lock the acting user's row first and the group row
second. This serializes conflicting changes within a group while preserving
the lock order used by joining. A self-leave has `removedById = null` and no
removal reason; an owner removal records the owner's ID and required reason.
This lets the join rule allow a self-left member to rejoin while blocking a
member removed by the owner.
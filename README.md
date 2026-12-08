# Aaroh

**Practise together. Keep the streak.**

Aaroh is a daily practice tracker for musicians, a bit like Strava for riyaaz.
You join a group, start a timer when you play, stop it when you finish, and the
server keeps score. A group's streak grows when every member practises that day
and resets when someone misses, unless that person spends a freeze they earned
with points.

It is a full-stack TypeScript project built as a capstone: the interesting
parts are the correctness of the streak rules, the concurrency control around
them, and the production habits (tests, structured logs, migrations, secrets).

## Live demo

**https://aaroh-delta.vercel.app**

Hosted on Vercel with a Supabase (Postgres, Mumbai) database. You can sign up
with any address, or explore the seeded demo musicians (accounts ending in
`@demo.aaroh.app`; the demo password is in `scripts/seed.ts`). Health check:
`/api/health`. A scheduled GitHub Actions workflow calls the day-close job
every three hours, which also keeps the free database from pausing.

## Features

- Accounts with hashed passwords, signed session cookies and login rate limiting,
  plus "Continue with Google" (OAuth code flow with PKCE, state and nonce checks,
  ID token verified against Google's keys, verified emails only)
- Groups with invite codes, public or private visibility, owner tools (remove a
  member with a recorded reason, transfer ownership), member caps
- One fixed **30-minute daily goal** for every group, added up across the day, and a
  **personal grace window** (set in your profile) that applies in every group. One
  practice counts in all your groups at once.
- A **solo streak**: every practice counts, with or without a group, and freezes
  can protect it too
- A practice timer whose clock lives on the **server**, safe against retries and
  double clicks, with a "today" view of who has practised
- Streaks per member and per group, a nightly **day-close job**, freezes that
  cover a missed day, and a points ledger that cannot double-award
- Musician profiles (instruments, genres, locality, years of training) with a
  public or private switch, plus a personal overview of streaks and totals
- **Contact requests**: contact details are never on profiles. A musician asks (who they are, where from, why), and the person asked approves and chooses what to share, or declines. Only the requester ever sees it
- **Find musicians**: search public profiles by locality, instrument, genre, years of experience, a keyword, and "open to teaching", with sorting and paging
- A **Practice Room** that runs in the browser: a metronome with Carnatic thalams, gati and a silent visual-only mode, a tanpura drone, and sustained piano or synth notes in nine scales
- Demo data script, 120+ unit tests, structured JSON logs with request IDs

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React pages] -->|JSON over HTTP<br/>session cookie| R[Next.js route handlers<br/>app/api/**]
  R --> V[zod validation]
  R --> A[Auth helpers<br/>bcrypt, JWT, rate limit]
  R --> D[lib/db<br/>transactions and locks]
  D --> RULES[Pure rules<br/>lib/streaks, lib/practice, lib/groups]
  D --> P[(PostgreSQL 16<br/>in Docker)]
  S[Scheduler] -->|Bearer secret| J[POST /api/internal/day-close]
  J --> D
  R --> L[pino logs<br/>request IDs]
```

Design rule: **decisions are pure functions, side effects are thin.** The
streak engine, the practice-date rule, join and leave permissions, freeze
purchase and tag cleanup take plain values and return plain values, so they are
unit tested without a database. The database layer gathers facts inside a
transaction, asks the pure function what to do, and writes the answer.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16 (App Router), React 19 | One codebase for pages and API |
| Language | TypeScript (strict) | Types catch rule mistakes early |
| Styling | Tailwind CSS 4 | Fast, consistent UI |
| Database | PostgreSQL 16 (Docker) | Transactions, row locks, constraints |
| ORM | Prisma 7 with the `pg` adapter | Typed queries and migrations |
| Auth | bcryptjs (cost 12), jose (HS256 JWT) in an httpOnly cookie | Standard and auditable |
| Validation | zod 4 | One schema per request body |
| Logging | pino with redaction | Structured logs, no secrets or personal text |
| Tests | Vitest | Fast unit tests of the pure rules |

## Run it locally

You need Node.js (developed on 26), npm, Git and Docker Desktop.

```bash
git clone https://github.com/Vainavi-B/aaroh.git
cd aaroh
npm install

# 1. environment
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env: set JWT_SECRET and DAY_CLOSE_SECRET to long random strings, e.g.
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. database
docker compose up -d
npx prisma migrate deploy
npx prisma generate

# 3. optional demo data (five musicians and a group with two weeks of history, plus seven more public profiles to search)
npm run seed

# 4. start
npm run dev                   # http://localhost:3000
```

Useful scripts: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run seed`.

After changing `prisma/schema.prisma`: run `npx prisma migrate dev`, then
`npx prisma generate`, then restart `npm run dev`.

## Demo script (about five minutes)

Run `npm run seed` first. All demo accounts use the password printed by the
seed script (`DemoPass123!` by default). Sign in as `meera@demo.aaroh.app`.

1. **Dashboard**: points, freezes, the group "Morning Riyaaz" with its streak.
2. **Group page**: the **Today** panel shows who has practised and who has not.
   Meera and Arjun met the goal, Kavya is partway, Ishaan and Nisha have not
   started. The member list shows each person's own streak. Ishaan lost his
   streak nine days ago; Kavya kept hers because she spent a freeze.
3. **Why those numbers**: open `docs/STREAKS.md`. The seed script does not
   hard-code streaks. It inserts practice history and runs the real day-close
   code, so the numbers come from the rules.
4. **Practice**: open Practice, start, wait a minute, stop. Show the progress
   bar. Refresh while it is running to show the server keeps the clock.
5. **Profile**: click your name in the top bar. Show your streaks per group,
   totals, and the edit form with the public/private switch. Open another
   member from the group page: Kavya's profile is public, Nisha's is private
   and shows "Profile not available".
6. **Practice Room**: open Practice room. Pick Aadi thalam, start the metronome, switch the sound off to show the visual-only mode. Then open Shruti, choose Tanpura and press start, and try Sustained piano with the Mohanam scale.
7. **Find musicians**: open Find musicians. Search `Chennai`, then tick "Open to teaching", then try instrument `veena, violin`. Nisha is private and never appears.
8. **Contact requests**: on a musician's profile press "Request contact details" and fill in who you are, where you are from and why. Sign in as the other person (see the Requests link in the top bar), approve with some contact text, then sign back in as the first person to see it. Meera already has one request waiting and one she sent.
9. **Day-close** (optional, terminal): call the job and show it is safe to
   repeat (see `docs/STREAKS.md`).

## API overview

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health` |
| Auth | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Groups | `GET, POST /api/groups`, `GET /api/groups/[id]`, `POST /api/groups/join`, `POST /api/groups/[id]/join`, `GET /api/groups/[id]/members`, `GET /api/groups/[id]/today`, `POST /api/groups/[id]/leave`, `POST /api/groups/[id]/transfer-ownership`, `POST /api/groups/[id]/members/[userId]/remove` |
| Practice | `POST /api/practice-sessions` (Idempotency-Key header), `GET /api/practice-sessions/current`, `POST /api/practice-sessions/[id]/stop` |
| Wallet | `GET /api/wallet`, `POST /api/wallet/freezes` (Idempotency-Key header) |
| Profile | `GET, PUT /api/profile`, `GET /api/profile/overview`, `GET /api/users/[id]/profile` |
| Contact requests | `GET, POST /api/contact-requests`, `GET /api/contact-requests/count`, `POST /api/contact-requests/[id]/approve`, `.../decline`, `.../cancel` |
| Discovery | `GET /api/musicians?q=&locality=&instrument=&genre=&teaching=1&minYears=&sort=&page=` |
| Internal | `POST /api/internal/day-close` (Bearer secret) |

## Decisions worth reading

- **Server time is the authority.** Start and stop are timestamped by the
  server; the browser only draws the clock.
- **Idempotency everywhere it matters.** Start uses a client key, stop is safe to
  repeat, points and freeze spending use unique ledger keys.
- **Append-only ledger.** Balances are sums, so history is never lost.
- **One global lock order.** User rows first (ascending id), then the group row,
  in every transaction, so transactions cannot deadlock each other.
- **Contact details move only by consent.** The shared text is stored on the request
  and returned only to the requester, only once approved. Answers are locked on the
  request row so two answers at once cannot both win, and limits stop spam (one open
  request per person, ten waiting at a time, a 7 day wait after a decline).
- **Search never widens access.** Find musicians reads public profiles only, never
  selects email, and passes every typed value as a query parameter, never as SQL text.
- **Private means invisible.** Private groups and private profiles answer 404, the
  same as "does not exist", so nothing can be probed.
- **Pure rules, tested.** A 30-day simulation test plays the streak engine over a
  month with misses and freezes.

More detail: `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/DSA_MAP.md`,
`docs/STREAKS.md`.

## Project layout

```
app/                 pages and route handlers (app/api/**)
components/          shared React components
lib/auth/            passwords, sessions, cookies, rate limiting
lib/db/              database access: transactions, locks, ledger, day-close
lib/groups/          group rules (pure)
lib/practice/        session state machine, practice date, progress rules (pure)
lib/streaks/         streak engine, dates, wallet rules (pure)
lib/profile/         profile tag rules (pure)
lib/discover/        search filter parsing (pure)
lib/contact/         contact request rules (pure)
lib/validation/      zod schemas
lib/logging/         pino logger and request IDs
prisma/              schema and migrations
scripts/seed.ts      demo data
tests/               Vitest unit tests
docs/                design notes
```

## Known limits and next steps

- The login rate limiter is in memory, so it is per server process. A shared
  store such as Redis is needed with more than one instance.
- The day-close job must be triggered by a scheduler (cron, a hosted cron
  service, or a queue worker). It is idempotent, so running it more often is safe.
- Search matches text inside profiles with `position()` and a scan of public
  profiles. That is fine for thousands of profiles; for a large user base it would
  move to trigram or full-text indexes. Discovery of bands and messaging between
  musicians are not built.
- Emails typed into the signup form are format-checked, normalised and unique, but
  ownership is not verified, and there is no forgot-password flow; both need an
  email service. Google sign-in covers both for Google users. A Google login is
  refused if its email already belongs to a password account, because an unverified
  signup could otherwise be used to pre-claim someone else's address.
- Not built yet: microphone-based "verified" practice, and metrics and tracing.

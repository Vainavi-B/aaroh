# Project: Aaroh
A web app for musicians (like Strava for sports people). Groups hold each
other accountable via daily practice streaks.

## Features (priority order)
1. Groups + streaks: individual streak, group streak (resets if ANY active
   member misses), freeze tokens bought with streak points, owner can
   remove members (reason + audit log). Days evaluated in the group's
   timezone with a 3 AM grace window.
2. Practice logging: server stores started_at and is the time authority.
   Session state machine CREATED -> RUNNING -> STOPPED/EXPIRED. Stop is
   idempotent. Optional on-device mic activity summary (never decides the
   streak).
3. Practice Room (Web Audio API): lookahead-scheduler metronome, data-driven
   thalam simulator (Aadi, Rupakam, Khanda Chapu, Misra Chapu), shruti drone.
Out of scope for now: drive, AI analyser, discovery/ratings.

## Stack (fixed)
Next.js (App Router) + TypeScript + Tailwind, PostgreSQL (Docker Compose),
Prisma, hand-written auth (bcrypt + JWT httpOnly cookie via jose), Vitest,
pino, prom-client. No src/ directory: paths are app/, lib/, prisma/ at the
project root. No Redis for now.

## Rules
- I am a beginner. Explain concepts in plain English before using it.
- Work in small steps. After each step tell me what you did, why, which data
  structure/algorithm is used and its complexity, and edge cases.
- Keep pure logic (streak engine, thalam model, state machine) in
  framework-free files under lib/ so it can be unit tested.
- I write the streak engine myself: give explanations, a skeleton and tests,
  then review my code.
- Do not write code until I approve a plan.
- Keep docs/ARCHITECTURE.md, DSA_MAP.md, DECISIONS.md updated.
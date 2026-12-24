# From blank folder to tested release

## The first hour

Run `bash scripts/check-kit.sh`. Read the local LifeOS summary, choose the project conventions once and record decisions. Preserve these foundation files. Scaffold in subdirectories, never use a generator that empties the root. Create the root workspace and lockfile, enable strict checking, and make the first failing test the collision case in `reference/ghost.test.mjs`. Port the fixture into the pure TypeScript engine. Then put it on screen. A new visitor should be able to move a ghost before creating an account. The first launch must lead directly to a playable board.

Default to npm workspaces + Node 24 + React/Vite + TypeScript + Fastify + PostgreSQL 17. Prefer a compatible package manager already used by LifeOS if detected. Keep a single lockfile, commands and docs consistent, including CI and Docker. No requirement to reproduce its framework. If Docker is missing, finish local engine, PWA, unit tests and available UI checks before documenting the missing DB tests. A memory adapter is for development/tests only.

## Sequence and stop conditions

| Milestone | Implement in this order | Evidence required to advance |
|---|---|---|
| M0 Foundation | Contracts, deterministic test clock, tooling, local-only dev DB, example configuration, build and test workflow | Fresh install, typecheck, minimal unit test, production bundle |
| M1 First five | G01–05, responsive board, real rule traces, animated moves, language toggle, three hint depths, undo, retry, keyboard/touch, guest save | Clean solve and failed replay, same draft in both languages, viewport captures, reload test |
| M2 Accounts | Same-origin API, migrations, invites, sign-in/logout, preferences, guest import, owner scoping, versioned saves, offline queue | Two users and two devices, concurrent submit, expiry, offline reconnection and replay verified against real DB |
| M3 Ghost release candidate | G06–50 and verified boss sequences, world map, progression, daily five, infinite and Shadow | 50 validated levels, 5 bosses, deterministic daily and adaptive fixtures, first complete Docker staging drill |
| M4 Worlds | Build N, P, D, T, M, U in order. Finish one five-level arc and test it before the next. Add one renderer family at a time | 350 distinct campaign records, 35 boss encounters, all puzzles solvable, localized and included in navigation |
| M5 Remaining modes | Blitz, private real-time multiplayer, Mystery, extended Shadow after final boss, stats and accessibility settings | Two real browser contexts, reconnect and abandonment, timing, no fake players, reduced motion |
| M6 Release | Full regression, load and accessibility review, stage on isolated containers, backup/restore rehearsal, deployment docs and update rehearsal | Clean installation and upgrade from previous schema, rollback drill, reproducible build, signed-off evidence with gaps called out |

Never treat a milestone as permission to abandon the remaining scope. Do not expose unfinished worlds as clickable dead ends. Hide incomplete modes behind development flags until verified. Check the full release manifest in production CI. A demo run can exercise M1 independently. Do not report a partial release as complete.

## Deliverables Claude must leave

1. One repository with working local development and CI using the same commands. Owner instructions for Mac and a Linux VPS.
2. A game that works in desktop browsers, mobile Safari and Android Chrome, with optional installation. No native store dependency.
3. Per-account progress and export, bilingual content, replayable puzzles, real human duels and deterministic daily challenges.
4. A validated content catalogue with proof of solutions, versioned migrations, automated checks, screenshots for review and measurable limits.
5. A working deployment package, final DEPLOYMENT.md, smoke tests, update and rollback procedure, backup verification, release notes and exact remaining risks. Owner should need no source inspection to see release status.

# Quality gates for a low-review owner

Treat every check as part of the feature. No “verified” label without actual output. Evidence is more useful than the number of generated files. Record commit, command, date, environment, failing and passing counts and remaining uncertainty. Never commit personal data, browser storage, environment dumps or credentials in screenshots or logs.

## Standard contributor interface

Expose root scripts for dev, build, lint, typecheck, test, test:db, test:e2e, check:content, check:i18n and verify. Commit the selected lockfile and use frozen installs. Use Vitest or the Node runner for core tests, Playwright for end-to-end checks, axe for accessible routes and a disposable real PostgreSQL instance for migrations. CI builds the same image as production. Limit workers on the small host. No permanent green placeholder tasks.

| Gate | Required behavior |
|---|---|
| Static | Strict compiler, lint, format, dependency boundaries, unused exports and no unexplained suppressions |
| Domain | Every mechanic has golden traces, deterministic seed tests, no mutation, invalid input, undo, tie handling, property checks and failure minimization. Target 90% branch coverage on engine and reward logic |
| Content | Verify legal paths, witnesses, actual objective, public/private split, equivalent answers, stable IDs, honest difficulty, hints, boss checkpoints, 350/35/7 count for full release |
| Persistence | Empty DB and previous-version upgrades, tenant separation, duplicate submit, concurrent clear, stale revision, midnight rollover, recovery and export/delete |
| Interaction | Chromium, Firefox and WebKit. Mouse, keyboard, touch emulation, real drag cancel, focus return, mid-round switch, replay scrub, reduced motion, deep links |
| Layout | 320×568, 360×740, 390×844, 844×390, 768×1024, 1280×800, 1440×900. No hidden action, overlap or accidental page scroll. Test 200% zoom |
| Resilience | Refresh at each round state, offline launch after first load, pending results, service worker upgrade, server restart, room reconnect, lock contention, missing assets |
| Release | Clean install, image startup as non-root, DB permissions, loopback readiness, migration failure, backup validation, disposable restore, previous image on upgraded schema and smoke tests |

Default budgets are proposed engineering targets. Measure them and document real devices. Initial JS ≤ 250 KiB compressed before optional worlds. First input ready within 3 seconds on a representative midrange phone on a documented connection. Input feedback within 100 ms, avoid long tasks over 50 ms on typical actions. Lazy-load worlds, offload expensive solver work and stop idle animations. Test 10 active players plus two simultaneous rooms and verify memory alongside the existing workload. Never call emulation a real iPhone test.

## Release-critical scenarios

1. Pick 4 then 3, see the collision, replay backwards, change to English, remove a tile, undo, try 1 then 0 and receive exactly one grant. Confirm both winning orders.
2. Account A signs out while offline with pending data. Account B cannot see A's drafts, outcomes, replay or recommendations. After reconnect nothing is submitted for B on behalf of A.
3. Double tap a boss completion from two tabs while retrying an HTTP request. Verify a single unlock and a single XP grant. Replay improves stars without XP.
4. At 23:59 India time open a daily. Cross midnight and keep the old draft. Five new matching daily puzzles appear to another user. Verify the weekly boundary.
5. Pause a screen reader on a rule. Activate reduced motion. A tap and a keyboard action follow the same legal path and focus is restored after help closes.
6. Join a private duel with two browser contexts. Drop one connection, reconnect, resend an acknowledged move, time out a round and finish. Check no opponent answers leaked.
7. Verify unsupported content versions produce a recoverable explanation. Old saves remain readable after a content update. Test migration with realistic anonymized fixtures.

## Self-review before handoff

Read the actual diff twice, first for state and correctness, then for controls and language. Identify the most likely regression, write a test for it and record findings. Remove dead pathways, debug scaffolds and temporary instrumentation. Run the final suite from a clean checkout. Provide release evidence and limitations without asking the owner to inspect code.

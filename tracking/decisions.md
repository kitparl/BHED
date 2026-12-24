# Decision log

| ID | Default | Why | Revisit when |
|---|---|---|---|
| 01 | Standalone same-origin PWA | Fits a self-hosted multi-device game | Owner requests native distribution |
| 02 | One Node service and one PostgreSQL DB | Simple recovery and transactional rewards | Measured load justifies scaling |
| 03 | Independent accounts, invite-only signup | Isolates LifeOS and bounds a small deployment | Owner requests public launch or SSO |
| 04 | Deterministic rule-based Shadow | Explainable, no paid runtime AI | User studies show a specific gap |
| 05 | India calendar, English and Roman Hinglish | Owner context and one common daily set | Additional regions are requested |

Add actual LifeOS scan findings, choices, alternatives considered, impact, date and evidence. These defaults are recommendations, not claims about LifeOS.

## Build decisions

| ID | Date | Decision | Why and impact |
|---|---|---|---|
| 06 | 2026-12-24 | LifeOS scan: npm lockfile, TypeScript, ESLint, `scripts/deploy.sh` with fetch, migration, readiness, rollback signals | Matched: npm, TypeScript, ESLint, a deploy script with migration, readiness and rollback. Different: Docker Compose instead of a host process manager, plain CSS instead of Tailwind. Only the sanitized summary was read |
| 07 | 2026-12-24 | TypeScript 6.0 instead of 7 | typescript-eslint does not support 7 yet |
| 08 | 2026-12-24 | Levels come from hand-written mechanics and arc rules. Seeded generation proposes boards, the solver filters them, and the chosen boards are frozen as data | Every board has a proven witness, a proven miss and a measured luck rate. They are not individually hand-composed, and human difficulty playtesting is still open |
| 09 | 2026-12-24 | `POST /campaign/:level/attempts` in addition to run routes | Offline rounds can sync without knowing a run ID |
| 10 | 2026-12-24 | No outbox table | Nothing consumes notifications. An unused table would be a placeholder |
| 11 | 2026-12-24 | Hints and miss counts from offline or guest play are reported by the client | Hint text ships in the app, so it cannot be enforced. The server still replays every move |
| 12 | 2026-12-24 | G01 is never Shadow evidence | It is the guided first round |
| 13 | 2026-12-25 | A hint used in a boss stage that was then cleared counts for the whole boss | Otherwise a checkpoint would erase it |
| 14 | 2026-12-25 | The release gate runs on the server in throwaway containers, one check at a time when under 6 GB is free | Fails closed without a CI service. Costs about 1.3 GB of memory for a few minutes |
| 15 | 2026-12-25 | Browser tests are in `npm run verify` and CI, not in the server gate | Three browsers would add several GB to a small VPS |
| 16 | 2026-12-25 | Base images are pinned by digest, in `Dockerfile`, `ops/compose.yaml` and `deploy.sh` | Same build every time. They must be refreshed by hand, see docs/11-maintenance.md |
| 17 | 2026-12-25 | The moves of a round are removed after 90 days. The result stays | Shadow looks back 30 days. Statistics need only results |
| 18 | 2026-12-25 | Restoring live data keeps the earlier database under another name | A mistaken restore can be undone |
| 19 | 2026-12-25 | Blitz and duel boards are sent without hints | Those modes are competitive |
| 20 | 2026-12-25 | Every world's first level is open from the start. Cross-world mix needs all seven world bosses | Owner asked for it. Levels inside a world still open one by one |

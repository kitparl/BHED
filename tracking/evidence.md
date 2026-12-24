# Evidence ledger

No Git revision exists yet, so rows are identified by date.

| Milestone / revision | Environment, date | Command or interaction | Expected and observed result | Artifact | Remaining risk |
|---|---|---|---|---|---|
| Kit | macOS, Node 24.24, 2026-12-24 | `bash scripts/check-kit.sh` | 8 pass, 0 fail, 1 skipped (Linux-only mock deploy) | tests/kit, tests/deploy | Linux run pending |
| Engine and content | same | `npx vitest run` | 64 pass | tests/unit, tests/worlds | No human difficulty testing |
| Server | same, PostgreSQL 17 in Docker, 2026-12-25 | `bash tools/test-db.sh npx vitest run -c vitest.db.config.ts` | 38 pass. Found and fixed: lost first socket message, duel start race, Shadow reset boundary | tests/db | Load not measured |
| Web app | macOS, Playwright 1.66, 2026-12-25 | `npm run test:e2e` | 92 pass (Chromium 43, Firefox 22, WebKit and emulated iPhone 27) | tests/e2e | Emulated phones only |
| Screens | same | Personal inspection of all 70 mechanics at 390×844, samples at 1280×800, 844×390, 320×568, 768×1024 | Fixed: duplicate controls, clipped dial labels, unwinnable U26 control layout, idle animation using 40% CPU, stretched and wrapped buttons | | |
| Rules | same, Node 24.24 | `npx vitest run --coverage` | 77 pass. Branches 95.3%, lines over 98% in engine and reward code | tests/unit, tests/worlds | |
| Server, second pass | same, PostgreSQL 17 | `npm run test:db` | 40 pass. Added: sockets end after a password reset, old moves are removed | tests/db | |
| Reload bug | same, three engines | `modes.spec.ts`, reload with a slow profile request | Failed before the fix, passes after. A reloaded Blitz page wrote before its security token had arrived | apps/web/src/api.ts | |
| Load | same, server from source | `npm run check:load` | 10 players and 2 duels for 20 s, 1184 requests, 0 failed. Attempt median 81 ms, 95% within 140 ms. Memory at most 240 MiB | tools/load.ts | Not measured on the VPS |
| Release gate | Docker on arm64 | `bash scripts/verify-release.sh REVISION` | Pass. 40 database tests, non-root, read-only, migrated twice, previous image on the new schema | scripts/verify-release.sh | |
| Gate memory | 2 CPUs, limited containers | `SERIAL=1 bash tools/verify.sh` | Pass with 2.0 GB (120 s, peak 1.1 GB) and 2.6 GB (109 s, peak 1.3 GB). Lint runs out of memory at 1.5 GB | tools/verify.sh | |
| Intel/AMD image | emulated linux/amd64 | build, password hash, migrate command | Starts and hashes correctly | Dockerfile | Full suite ran on arm64 only |
| Final tree | same | `npm run verify`, then `scripts/verify-release.sh` on an identical copy | Both pass. 92 browser tests, 40 database tests, 77 unit tests | | |
| Local start | same | `npm run dev`, sign up and open Daily in Chromium | Works. Found and fixed: it shared port 8080 with another project on this computer. It now uses 4298 and refuses a port in use | tools/dev.sh | |
| Owner report, start from Node 22 | macOS, Node 22.15 in the terminal, 2026-12-25 | `npm run dev` | Failed for the owner with an unknown .ts extension. Earlier runs had Node 24 set by hand. Scripts now pick Node 24 from nvm, or stop with a clear message | tools/node24.sh | |
| Owner report, "Kuch gadbad hui" | Chromium and WebKit on `npm run dev`, 2026-12-25 | Guest visit to every screen | Every campaign level failed in development only. The browser refused the JSON level files. The built app was not affected. Also fixed: Vite printed 127.0.0.1, where writes are refused, and Blitz could open as already over | tests/e2e/dev.spec.ts, now part of `npm run verify` | |
| Owner report, release fails in the unused-code check | Linux arm64 container, Node 24.24, address space limited with `ulimit -v`, 2026-12-25 | `npx knip` with and without `KNIP_DISABLE_RAW_TRANSFER=1` | Without: "Array buffer allocation failed" at 6 and 8 GB. With: passes at both. A planted unused file was reported identically by both | tools/verify.sh | Not run on the VPS |

## Deployment rehearsal

In a separate Docker (`docker:dind`) with a throwaway repository. Revisions exist only there.

| Step | Result |
|---|---|
| First release killed after the database volume was created | Marker kept, no containers left behind |
| Release again (v1 `bdd80f3`) | Healthy on 127.0.0.1:4197, new account and level saved. App 50 MiB, database 43 MiB |
| Update with the same revision | No change |
| Update to v2 `175b2eb` with an extra migration | v1 image passed on the new schema, backup taken, account and progress kept, 164 s |
| Update to v3 `744e17d`, which fails only at the real address | Update refused, v2 restored automatically, 185 s |
| Rollback to v1 on the v2 schema | 7 s. Old account signs in, new account can be made |
| `verify-backup` | **Failed at first.** The dump was never passed to the container. Fixed in deploy.sh, then passed. A junk file is refused |
| `restore.sh check` | App starts on the restored data, counts match |
| `restore.sh cutover` | 8 s. Old account signs in. The earlier database is kept. A junk file leaves live data unchanged |

## Platforms

| Platform | State |
|---|---|
| Chromium, Firefox, WebKit on macOS | Automated tests pass |
| Phone and tablet sizes, touch | Emulated only |
| Real iPhone, Android, Windows | Not tested |
| Linux server | Containers only, not the VPS |

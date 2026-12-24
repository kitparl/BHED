# Working on BHED after release

Use the same local checkout for future requests. Keep release operations on a separate VPS checkout. The local update launcher passes the requested change as text to Claude Code. It does not execute that text as shell commands or release it.

```bash
bash update.sh "Add a 0.5x replay speed. Save it per player and preserve existing replays."
bash update.sh "Fix the repeated XP issue after a slow connection."
```

## Change protocol

1. Read the request, current files, latest status, active user changes, known data contract and tests. Name the affected feature and the smallest compatible change. Clarify only if necessary.
2. For a defect, reproduce and write a failing regression. For a new feature, write acceptance cases including mobile, keyboard, both languages and per-account persistence. Reuse the existing engine, settings, design tokens, translations and event contracts.
3. Keep saved games and replays compatible. Add a migration and previous-release test if needed. Use new content versions without changing earned rewards. No mass refactor or dependency refresh in a small fix.
4. Run targeted tests then the complete release gates. Record evidence. Update the owner guide, scripts, changelog, and release number. List what changed, what was verified, what is unverified and whether migration is needed.
5. Leave an inspectable diff and immutable release recommendation. Do not push without authorization. The owner chooses which revision the separate VPS checkout runs. See DEPLOYMENT.md.

## LifeOS comparison

Read the generated metadata summary only. Record detected package manager, app layout, database library, deployment and maintenance script names. Align safe naming and workflow conventions where supported by evidence. The scanner checks standard deploy.sh and update.sh paths for a small fixed set of workflow signals such as backup, migrations and readiness. These are hints only, including possible matches in comments. Never assume a script is safe or complete based on these signals. If an exact convention is necessary, request an owner-approved sanitized excerpt. Never write to or run the sibling project. Distinct accounts, ports, cookies, secrets, Caddy site, volumes, backups and project names are intentional.

## Where things live

| To change | Start here |
|---|---|
| A puzzle rule | `packages/engine/src/worlds/`, one file per world |
| Which boards are in the campaign | `packages/content/src/recipe.ts` and `tools/build-content.ts` |
| Any wording | `packages/i18n/src/`, always as an English and Hinglish pair |
| How a board looks | `packages/ui/src/scenes.tsx`, `apps/web/src/scenes.css` |
| A screen | `apps/web/src/screens/` |
| Scoring, XP and unlocking | `packages/content/src/rewards.ts`, `apps/server/src/play.ts` |
| Duel rules | `apps/server/src/duel.ts` |
| Database tables | Add an entry at the end of `apps/server/src/migrations.ts` |

## Commands

| Command | What it proves |
|---|---|
| `npm run dev` | Local game with live reload and a throwaway database |
| `npm run verify` | Every gate below in one go |
| `npm run lint`, `typecheck`, `check:unused` | Style, types, import boundaries, dead code |
| `npm test` | Rules, golden boards, properties, language |
| `npm run test:db` | Accounts, sync, rewards and duels on a real PostgreSQL |
| `npm run test:e2e` | Real browsers. Add `-- chromium` for one engine |
| `npm run check:content`, `check:i18n` | 350 solvable levels, both languages complete |
| `npm run check:load` | Ten busy players and two duels for 20 seconds |
| `bash scripts/verify-release.sh REVISION` | The release gate that `deploy.sh` runs on the server |

## Rules that protect saved games

- **Never edit a released migration.** The migrate command compares checksums and stops. Add a new one that only adds tables, columns or indexes, so the previous image still works after a rollback.
- **Released boards stay as they are.** `npm run content:build` only fills in missing levels. Its `--rewrite` option replaces all 350 and was meant for the time before the first release. If one released board must change, raise its `version` too, so an old offline result is refused with a clear message instead of being judged on the wrong board.
- **A changed rule needs a new engine version** in `packages/engine/src/level.ts`. Rounds started on the old version then ask the player to start again.

## Every few months

1. Run `npm outdated` and `npm audit`. Update one group at a time and run `npm run verify`.
2. Refresh the pinned images. Run `docker buildx imagetools inspect node:24-alpine` and `docker buildx imagetools inspect postgres:17-alpine`. Put the new top-level digest in `Dockerfile` for Node. PostgreSQL appears in both `ops/compose.yaml` and `deploy.sh`, so change both.
3. Stay on PostgreSQL 17. A new major version cannot read the old data folder and needs a dump and restore.
4. After updating Knip, keep `KNIP_DISABLE_RAW_TRANSFER=1` in `tools/verify.sh`. Knip 6.58.0 with oxc-parser 0.162.0 otherwise reserves a 6 GiB buffer and the release stops on small servers. It only changes how the parser returns its result, not what is checked.
5. Do a restore check on a recent backup as described in DEPLOYMENT.md.

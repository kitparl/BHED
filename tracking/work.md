# Work queue

Replace each blank only after its acceptance tests pass. Add exact subtask, files, failing check and next command before a pause.

- [x] M0 workspace, tooling, first oracle and CI
- [x] M1 first five interactive bilingual levels
- [x] M2 accounts, preferences, persistence and offline synchronization
- [x] M3 G01–G50, daily, endless, Shadow and staging
- [x] M4 N01–N50
- [x] M4 P01–P50
- [x] M4 D01–D50
- [x] M4 T01–T50
- [x] M4 M01–M50
- [x] M4 U01–U50
- [x] M5 Blitz, human duels, Mystery, personalized finale
- [x] M6 regression, operator rehearsal, release docs and update verification

## Slice log

- Engine, solver, frozen content, i18n, contracts: done. `packages/*`, `tools/build-content.ts`.
- Server: done. `apps/server/src`. Tests in `tests/db` and `tests/unit/duel.test.ts`.
- Web app: done. `packages/ui`, `apps/web`. Tests in `tests/e2e` and `tests/unit/views.test.ts`.
- Tooling: done. `npm run verify`, `.github/workflows/ci.yml`.
- Release: done. `Dockerfile`, `scripts/verify-release.sh`, `scripts/restore.sh`, rehearsed install, update, failure, rollback and restore.

## Open, needs a person

- [ ] Play on a real iPhone, a real Android phone and a Windows PC
- [ ] Play a sample of levels in every world and judge the difficulty
- [ ] Create the first commit and a private repository
- [ ] First deployment to the VPS, then set up daily and off-server backups

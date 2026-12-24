# What has actually been tested

Run `bash scripts/check-kit.sh` with Node 24. On Linux, the kit checks include simulated release operations. On other platforms the Linux-only mock deployment test is skipped.

- All 30 legal ordered pairs for G01. Two clear the board. Deterministic replay and malformed-input rejection.
- Catalogue counts, stable progression, boss membership, starter copy placeholders and entry-guide links.
- Allowlisted LifeOS metadata classification using an artificial checkout. Launch and maintenance prompts using a stand-in CLI. No real Claude account or LifeOS folder was used.
- Linux shell orchestration with test doubles for Docker, Git and HTTP. Guards cover missing implementation, invalid and repeated initialization, a dirty checkout, failed dump, failed migration, failed readiness, healthy repeat update and previous-image rollback.
- Bash syntax and ShellCheck, plus separate CSV and YAML parsing at packaging time.

Those tests apply to this kit, not the future application. They do not validate a real image build, PostgreSQL dump/restore, Caddy, VPS, browser game, external CLI session or AI-generated source. Real release tests remain mandatory in the implementation ledger.

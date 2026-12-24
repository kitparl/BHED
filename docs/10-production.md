# Account safety and operations

Use established maintained libraries and verify current official guidance at implementation. Default to invite-only access with instant guest play. Keep BHED identity independent. No reading LifeOS user tables, credentials or session tokens. An explicit future integration needs a separate reviewed design.

- Use an audited Argon2id package and per-password salts. Benchmark under the VPS memory budget using at least the current OWASP minimum. Bound concurrent logins and use account plus network throttling. No plaintext secrets, logins in URLs or public recovery endpoints. Revoke sessions on credential reset.
- Use server-side opaque sessions with a Secure, HttpOnly, host-only cookie, SameSite=Lax or stricter, path /, expiry, rotation and revocation. Use CSRF tokens and check origin on mutations. Check origin and session on sockets. Reject untrusted proxy headers. No wildcard CORS. Use TLS at the existing proxy.
- Validate every request, scope every query by authenticated account, use bound SQL parameters, limit payloads, serve an explicit public asset directory, set CSP, frame restrictions, nosniff and a conservative referrer policy. Test CSP with the real PWA. No untrusted HTML or arbitrary JavaScript puzzles.
- Log request IDs, durations, error class, version and health only. Redact credentials, cookies, handles, IP addresses and private answers. Keep raw attempts for a documented short period with explicit replay retention and account controls. Rotate logs. Alert on repeated migration errors, disk depletion and failed backups.
- Separate dev, test and production with distinct secrets, Compose projects, volume names and databases. Keep secrets outside source. No public Postgres port. Use a dedicated non-root app user and a migration role. Never mount Docker socket in the app. Inspect dependency advisories and base image maintenance before release. Pin release image digests.
- Use expand-and-contract migrations. Add compatible fields and indexes, backfill in bounded batches, move reads and retire obsolete fields only after a separately verified rollback window. A failed migration must leave the previous app functional. No automatic destructive migration or in-place restore.
- Set daily encrypted off-host backups and test a restore on a disposable instance. Agree on retention and storage before scheduling. Suggested starting point is 7 daily and 4 weekly copies when storage permits. Record actual backup location, encryption custody, last success and recovery time in the final owner guide without recording secrets.

References for implementation checks

- [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [PostgreSQL 17 logical backup](https://www.postgresql.org/docs/17/backup-dump.html)
- [Docker Compose readiness](https://docs.docker.com/reference/cli/docker/compose/up/)
- [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)

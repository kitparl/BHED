# Storage, API and synchronization

Choose SQL migrations with a version table and an advisory migration lock. Separate schema owner for migrations from a least-privilege runtime login. Bootstrap the runtime role through a parameterized, idempotent migration command with a correctly quoted fixed role name. No runtime CREATE privilege. All timestamps UTC, India timezone for challenges, immutable published manifests. Use uuid keys and constraints, not name-based joins.

| Store | Identity / constraints | Essential fields |
|---|---|---|
| users, invites | Unique canonical handle, one-use hashed invite, foreign keys | Password hash, account state, created, invite expiry and consumed time |
| sessions | Unique hashed opaque token, user and expiry indexes | User, expiry, last use, revocation, CSRF binding |
| preferences | User PK and revision | en or hi-Latn, reduced motion, contrast, tutorial state, last active mode |
| campaign_progress | User + level unique | Best stars 0–3, attempts, first clear, stars revision |
| runs | UUID, owner + active mode index | Content version, seed, public board hash, draft, revision, phase, status, expiration |
| attempts | User + operation ID unique, index user/time | Run, action hash, moves, hints, result, miss tags, server duration |
| operations | User + idempotency key unique | Payload hash, stored response, expiry for retransmit |
| rewards | Unique user + grant type + scope | Amount, event, grant time. Never delete uniqueness with retry cache |
| daily_sets | India date + slot 1–5 PK | Puzzle, seed, immutable versions and hash |
| skill_history | User + skill + update revision | Counts, recency and latest explainable miss |
| rooms, members, rounds | Private room, unique membership, per-round result | Expiring code hash, ready state, server deadlines, seq, verified scores |
| outbox | Unique event ID, pending time index | Reliable post-commit notifications with bounded retention |

Every player query is scoped from the authenticated session. Never use an ID supplied by a client as authority. Index foreign keys and cap all history responses. Prefer restricted joins and transaction tests using two real DB connections. Avoid identifying telemetry. Retain summary metrics separately from detailed traces. Document and test account export, deletion and backup expiry.

## HTTP under /api/v1

- POST /register, /login, /logout. Invitations by default. Non-enumerating errors, CSRF protection and session rotation. Provide a private CLI to issue a one-use invite and recover an account locally. Never ship a permanent admin password.
- GET /me returns profile, preferences, progress summary, revision and server time. PATCH /me/preferences uses If-Match. GET /me/export returns a download. DELETE /me requires recent reauthentication and explicit confirmation.
- GET /campaign and GET /daily return public manifest projections. GET /shadow explains the recommendation. POST /runs takes mode and a permitted level or daily slot. Return runId, public config, version, revision and server deadlines.
- GET /runs/:id resumes a run. PUT /runs/:id/draft uses optimistic revision. POST /runs/:id/hints returns next localized hint key. POST /runs/:id/attempts accepts only actions and version. No arbitrary SQL, code, score, elapsed time or answer override.
- POST /guest-import validates a bounded bundle and replays eligible guest records. Explicit consent required. POST /rooms, POST /rooms/join, GET /rooms/:id and WS /api/v1/live use the same session and account checks.
- GET /health/live returns process liveness. GET /health/ready returns 200 only after DB connectivity and compatible schema. Report minimal public data. Both bypass caches. Use 503 on readiness failure.

Use JSON schema with limits on fields, body size, action count and string lengths. Error envelope is {code, messageKey, params, requestId, retryable}. Status codes include 400 malformed, 401 expired, 403 forbidden, 404 unavailable, 409 stale or key reuse, 422 illegal action, 429 throttled with Retry-After, 503 unavailable. Never send raw stack traces.

### Example request contract

```json
{
  "revision": 3,
  "engineVersion": "ghost-v1",
  "actions": [
    {"kind":"pick","value":1},
    {"kind":"pick","value":0},
    {"kind":"split"}
  ]
}
```

For mutations accept Idempotency-Key and check existing committed responses before optimistic version checks. Same key and payload returns the stored result. A different payload is a conflict. Serialize conflicting updates with row locks in a consistent order. On duplicate requests from different devices the permanent reward constraint is the final guard. Retry transient DB failures a bounded number of times. Keep authoritative time and scoring server-side. Delay grants until committed.

## Offline and multi-device

Cache only immutable assets and public playable manifests, never authenticated API responses, exports or cookies. Install a versioned service worker and prompt before activation during play. Store drafts by guest or account, run and schema version. Offline single-player accepts local actions, with pending rewards and explicit sync state. Competitive play needs connectivity. Flush in order on foreground and reconnect. Back off with jitter. Preserve unsent data across crashes. Stop after auth expiry and do not submit into a newly signed-in account. On sign-out clear private local caches, warn before discarding unsynced changes and disconnect sockets. Guest import merges best stars via validated attempts and de-duplicates rewards. Resolve stale drafts explicitly. Test two open tabs, two devices, service-worker updates during play and local storage denial.

## Private duel protocol

Authenticate the handshake, check origin, membership and expiration. Send room snapshot with monotonic sequence and server time. Ready → countdown → roundStart → submit → result → next → complete. Reject early, late, duplicate and out-of-room submissions. Hide rival answers until both finish or deadline. Heartbeat 15 s, reconnect grace 20 s without deadline extension. Client requests snapshot after sequence gaps. Persist each verified round. Disconnect beyond grace forfeits the round. Abandoned rooms expire, ties are valid. Rate-limit joins, frames and new rooms. Keep reconnect state on the single process backed by DB. No shared public leaderboard.

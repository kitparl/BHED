/** Append only. Never edit a shipped migration: its checksum is verified on every run. */
export const MIGRATIONS: readonly { readonly id: number; readonly sql: string }[] = [
  {
    id: 1,
    sql: `
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handle text NOT NULL, handle_key text NOT NULL UNIQUE,
  password_hash text NOT NULL, revision integer NOT NULL DEFAULT 0,
  shadow_since timestamptz NOT NULL DEFAULT now(), shadow_turn integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE invites (
  code_hash text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  consumed_at timestamptz, consumed_by uuid REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX invites_consumed_by ON invites (consumed_by);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_used timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, revoked_at timestamptz);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);
CREATE TABLE preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, revision integer NOT NULL DEFAULT 0,
  locale text NOT NULL DEFAULT 'hi-Latn' CHECK (locale IN ('en','hi-Latn')),
  reduced_motion boolean NOT NULL DEFAULT false, contrast boolean NOT NULL DEFAULT false, haptics boolean NOT NULL DEFAULT false,
  tutorial_done boolean NOT NULL DEFAULT false, last_mode text NOT NULL DEFAULT 'campaign');
CREATE TABLE campaign_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, level text NOT NULL,
  stars smallint NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3), attempts integer NOT NULL DEFAULT 0,
  first_clear timestamptz, content_version integer NOT NULL DEFAULT 1, revision integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, level));
CREATE TABLE runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL, puzzle_id text NOT NULL, puzzle jsonb NOT NULL, fingerprint text NOT NULL, engine_version text NOT NULL,
  phase smallint NOT NULL DEFAULT 0, phase_moves integer[] NOT NULL DEFAULT '{}', draft jsonb NOT NULL DEFAULT '[]', hints smallint NOT NULL DEFAULT 0, asked smallint NOT NULL DEFAULT 0,
  tries integer NOT NULL DEFAULT 0, revision integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','cleared','abandoned')),
  day date, slot smallint, week date, reason jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE INDEX runs_active ON runs (user_id, mode, status, updated_at DESC);
CREATE INDEX runs_expiry ON runs (expires_at);
CREATE TABLE attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op_id text NOT NULL, run_id uuid REFERENCES runs(id) ON DELETE SET NULL, mode text NOT NULL, puzzle_id text NOT NULL,
  mechanic text NOT NULL, skill text NOT NULL, phase smallint NOT NULL, actions jsonb NOT NULL, action_hash text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('clear','miss')), moves integer NOT NULL, hints smallint NOT NULL, stars smallint NOT NULL,
  tag text, first boolean NOT NULL, server_ms integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, op_id));
CREATE INDEX attempts_recent ON attempts (user_id, created_at DESC);
CREATE INDEX attempts_run ON attempts (run_id);
CREATE TABLE operations (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, key text NOT NULL, payload_hash text NOT NULL,
  response jsonb NOT NULL, expires_at timestamptz NOT NULL, PRIMARY KEY (user_id, key));
CREATE INDEX operations_expiry ON operations (expires_at);
CREATE TABLE rewards (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, type text NOT NULL, scope text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, type, scope));
CREATE TABLE daily_sets (
  day date NOT NULL, slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5), puzzle jsonb NOT NULL, engine_version text NOT NULL,
  hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, slot));
CREATE TABLE daily_solves (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, day date NOT NULL, slot smallint NOT NULL,
  solved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, day, slot));
CREATE TABLE skill_history (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, skill text NOT NULL, revision integer NOT NULL DEFAULT 1,
  clears integer NOT NULL DEFAULT 0, misses integer NOT NULL DEFAULT 0, last_at timestamptz NOT NULL DEFAULT now(), last_miss jsonb,
  PRIMARY KEY (user_id, skill));
CREATE TABLE shadow_weeks (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, week date NOT NULL, puzzle jsonb NOT NULL, PRIMARY KEY (user_id, week));
CREATE TABLE bests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind text NOT NULL, value integer NOT NULL, current integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, kind));
CREATE TABLE blitz (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, idx integer NOT NULL DEFAULT 0, score integer NOT NULL DEFAULT 0,
  puzzle jsonb NOT NULL, over boolean NOT NULL DEFAULT false);
CREATE INDEX blitz_user ON blitz (user_id, starts_at DESC);
CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code_hash text NOT NULL UNIQUE, state jsonb NOT NULL, seq integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE INDEX rooms_expiry ON rooms (expires_at);
CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seat smallint NOT NULL CHECK (seat IN (0,1)), PRIMARY KEY (room_id, user_id), UNIQUE (room_id, seat));
CREATE INDEX room_members_user ON room_members (user_id);
CREATE TABLE round_results (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, round integer NOT NULL, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  solved boolean NOT NULL, misses integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (room_id, round, user_id));
CREATE INDEX round_results_user ON round_results (user_id);
`,
  },
]
export const SCHEMA_VERSION = Math.max(...MIGRATIONS.map((m) => m.id))

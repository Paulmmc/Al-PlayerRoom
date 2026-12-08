CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  nickname text NOT NULL,
  bio text NOT NULL DEFAULT '',
  timezone text NOT NULL DEFAULT 'Asia/Shanghai',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS games (
  id text PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_editions (
  id text PRIMARY KEY,
  game_id text NOT NULL REFERENCES games(id),
  platform text NOT NULL,
  cover_path text NOT NULL DEFAULT '',
  cover_color text NOT NULL DEFAULT '#333333',
  status text NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS user_games (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  edition_id text NOT NULL REFERENCES game_editions(id),
  status text NOT NULL DEFAULT 'backlog',
  note text NOT NULL DEFAULT '',
  on_shelf boolean NOT NULL DEFAULT false,
  shelf_at bigint NOT NULL DEFAULT 0,
  removed_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  UNIQUE (user_id, edition_id)
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id text PRIMARY KEY,
  user_game_id text NOT NULL REFERENCES user_games(id),
  at bigint NOT NULL,
  text text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS play_plans (
  id text PRIMARY KEY,
  user_game_id text NOT NULL REFERENCES user_games(id),
  plan_date date NOT NULL,
  played boolean NOT NULL DEFAULT false,
  target text NOT NULL DEFAULT '',
  removed_at timestamptz,
  version integer NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS play_plans_active_day
  ON play_plans (user_game_id, plan_date)
  WHERE removed_at IS NULL;

INSERT INTO users (id, nickname, bio, timezone)
VALUES ('p-me', '我', '我的 Switch / PS5 / Steam 游戏库', 'Asia/Shanghai')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE user_games ALTER COLUMN shelf_at TYPE bigint;

ALTER TABLE play_plans ADD COLUMN IF NOT EXISTS tasks_ready boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS plan_tasks (
  id text PRIMARY KEY,
  plan_id text NOT NULL REFERENCES play_plans(id),
  body text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  position integer NOT NULL
);

CREATE INDEX IF NOT EXISTS plan_tasks_plan_position ON plan_tasks (plan_id, position);

CREATE TABLE IF NOT EXISTS plan_task_requests (
  plan_id text NOT NULL,
  idempotency_key text NOT NULL,
  task_id text NOT NULL,
  PRIMARY KEY (plan_id, idempotency_key)
);

INSERT INTO plan_tasks (id, plan_id, body, done, position)
SELECT 'legacy-' || id, id, target, false, 0
FROM play_plans
WHERE tasks_ready = false AND btrim(target) <> ''
ON CONFLICT (id) DO NOTHING;

UPDATE play_plans SET tasks_ready = true WHERE tasks_ready = false;

ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS entry_date date;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'note';
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS featured boolean NOT NULL DEFAULT false;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS updated_at timestamptz;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS legacy_image_lost boolean NOT NULL DEFAULT false;

UPDATE journal_entries
SET created_at = COALESCE(created_at, to_timestamp(at / 1000.0)),
    updated_at = COALESCE(updated_at, to_timestamp(at / 1000.0))
WHERE created_at IS NULL OR updated_at IS NULL;

UPDATE journal_entries
SET entry_date = (to_timestamp(at / 1000.0) AT TIME ZONE 'Asia/Shanghai')::date
WHERE entry_date IS NULL;

ALTER TABLE journal_entries ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE journal_entries ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE journal_entries ALTER COLUMN created_at SET NOT NULL;
ALTER TABLE journal_entries ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE journal_entries ALTER COLUMN entry_date SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE journal_entries
    ADD CONSTRAINT journal_entries_kind
    CHECK (kind IN ('note', 'progress', 'completion', 'screenshot'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS assets (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id),
  storage_key text NOT NULL,
  mime text NOT NULL,
  bytes integer NOT NULL,
  width integer,
  height integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS journal_images (
  id text PRIMARY KEY,
  entry_id text NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  asset_id text NOT NULL REFERENCES assets(id),
  position integer NOT NULL,
  UNIQUE (entry_id, position)
);

CREATE INDEX IF NOT EXISTS journal_entries_list
  ON journal_entries (entry_date DESC, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS journal_entries_game
  ON journal_entries (user_game_id, entry_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS journal_images_entry
  ON journal_images (entry_id, position);

CREATE TABLE IF NOT EXISTS journal_requests (
  owner_id text NOT NULL,
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  payload_hash text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, operation, idempotency_key)
);

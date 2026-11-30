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

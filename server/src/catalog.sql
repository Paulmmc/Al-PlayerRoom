ALTER TABLE games ADD COLUMN IF NOT EXISTS original_title text NOT NULL DEFAULT '';
ALTER TABLE games ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}';
ALTER TABLE game_editions ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}';
ALTER TABLE game_editions ADD COLUMN IF NOT EXISTS reviewed_at date;
ALTER TABLE game_editions ADD COLUMN IF NOT EXISTS checked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_store_key ON game_editions(platform,(details->>'storeId'))
  WHERE status='active' AND coalesce(details->>'storeId','')<>'';
CREATE TABLE IF NOT EXISTS catalog_revision (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  version bigint NOT NULL DEFAULT 1
);
INSERT INTO catalog_revision(singleton) VALUES (true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS catalog_pages (
  key text PRIMARY KEY, version bigint NOT NULL, ids text[] NOT NULL,
  next_cursor text, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS catalog_expiry ON catalog_pages(expires_at);
CREATE TABLE IF NOT EXISTS catalog_jobs (
  key text PRIMARY KEY, payload jsonb NOT NULL, priority int NOT NULL,
  state text NOT NULL DEFAULT 'queued', attempts int NOT NULL DEFAULT 0,
  due timestamptz NOT NULL DEFAULT now(), result jsonb, reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS catalog_queue ON catalog_jobs(state,priority,due);
CREATE TABLE IF NOT EXISTS catalog_metrics (
  metric text PRIMARY KEY, value bigint NOT NULL DEFAULT 0
);

ALTER TABLE catalog_revision ADD COLUMN IF NOT EXISTS next_request timestamptz NOT NULL DEFAULT now();

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_id text REFERENCES assets(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS agreed_at timestamptz;

CREATE TABLE IF NOT EXISTS wechat_identities (
  app_id text NOT NULL,
  open_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (app_id, open_id),
  UNIQUE (user_id, app_id)
);
CREATE TABLE IF NOT EXISTS wechat_unions (
  platform_id text NOT NULL,
  union_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (platform_id, union_id),
  UNIQUE (user_id, platform_id)
);
CREATE TABLE IF NOT EXISTS login_sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS login_sessions_owner ON login_sessions(user_id);
CREATE INDEX IF NOT EXISTS login_sessions_expiry ON login_sessions(expires_at);
CREATE TABLE IF NOT EXISTS wechat_states (
  state_hash text PRIMARY KEY,
  browser_hash text NOT NULL,
  channel text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_asset_deletions (
  storage_key text PRIMARY KEY
);

-- 历史个人库固定作为本机测试账号。遇到已绑定的旧库时整批回滚。
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
DO $$
DECLARE
  relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['wechat_identities','wechat_unions','login_sessions'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = relation_name::regclass AND conname = 'exclude_local_test_user'
    ) THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT exclude_local_test_user CHECK (user_id <> %L)', relation_name, 'p-me');
    END IF;
  END LOOP;
END $$;
UPDATE users SET is_test=true, nickname='测试账号'
WHERE id='p-me' AND NOT is_test;

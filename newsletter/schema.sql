-- D1 database "newsletter". Already applied; kept here for reference and rebuilds.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending','active','unsubscribed')),
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  unsubscribed_at INTEGER,
  last_confirm_sent_at INTEGER
);
CREATE INDEX IF NOT EXISTS subscribers_status ON subscribers (status, confirmed_at);

-- One row per feed item seen. done = 0 while its emails are still going out.
CREATE TABLE IF NOT EXISTS sent_posts (
  post_id TEXT PRIMARY KEY,
  title TEXT,
  sent_at INTEGER NOT NULL,
  recipients INTEGER NOT NULL DEFAULT 0,
  link TEXT,
  summary TEXT,
  done INTEGER NOT NULL DEFAULT 1
);

-- One row per (post, subscriber) attempt, so a run can resume where the last stopped.
CREATE TABLE IF NOT EXISTS deliveries (
  post_id TEXT NOT NULL,
  email TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  error TEXT,
  PRIMARY KEY (post_id, email)
);

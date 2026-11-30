CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  buyer_name TEXT NOT NULL DEFAULT '',
  child_name TEXT NOT NULL,
  behavior TEXT NOT NULL,
  wishes_json TEXT NOT NULL,
  message_text TEXT NOT NULL DEFAULT '',
  photo_key TEXT NOT NULL,
  photos_json TEXT,
  audio_key TEXT,
  status TEXT NOT NULL,
  preview_token TEXT NOT NULL UNIQUE,
  view_token TEXT NOT NULL UNIQUE,
  mp_preference_id TEXT,
  mp_payment_id TEXT,
  email_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_email ON orders (email);
CREATE INDEX IF NOT EXISTS idx_orders_preview ON orders (preview_token);
CREATE INDEX IF NOT EXISTS idx_orders_view ON orders (view_token);

CREATE TABLE IF NOT EXISTS magic_links (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- בית נוצץ - מבנה מסד הנתונים (D1) למשפחה חדשה.
-- הורץ אוטומטית ע"י .github/workflows/new-family.yml. בטוח להרצה חוזרת.
-- שוחזר מהשאילתות שבקוד (functions/api). לפני הקמת המשפחה הראשונה, כדאי להשוות למסד הקיים:
--   npx wrangler d1 export <db-name> --remote --no-data --output schema-live.sql

CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY,
  data TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO app_state (id, data, revision) VALUES (1, '{}', 1);

CREATE TABLE IF NOT EXISTS vouchers (
  code TEXT PRIMARY KEY,
  title TEXT,
  points INTEGER NOT NULL,
  assigned_child TEXT,
  expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'available',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  redeemed_by TEXT,
  redeemed_at TEXT,
  voided_at TEXT
);

CREATE TABLE IF NOT EXISTS voucher_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  child_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  kind TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS voucher_ledger_child ON voucher_ledger (child_id);

CREATE TABLE IF NOT EXISTS voucher_attempts (
  key TEXT PRIMARY KEY,
  bucket TEXT,
  failures INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bank_print_passes (
  code_hash TEXT PRIMARY KEY,
  child_id TEXT NOT NULL,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS bank_print_limits (
  child_id TEXT NOT NULL,
  week_start TEXT NOT NULL,
  PRIMARY KEY (child_id, week_start)
);

CREATE TABLE IF NOT EXISTS ai_image_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  object_key TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ai_image_usage_day ON ai_image_usage (day);

-- MHDLabs GPS v1 Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  identifier_hash TEXT UNIQUE NOT NULL,
  identifier_hint TEXT NOT NULL,
  platform TEXT DEFAULT 'android',
  is_active INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  last_latitude REAL,
  last_longitude REAL,
  last_fix_at INTEGER,
  last_battery REAL,
  last_charging INTEGER,
  last_speed REAL,
  last_bearing REAL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS positions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  fix_time INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  speed REAL,
  bearing REAL,
  altitude REAL,
  accuracy REAL,
  battery REAL,
  charging INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_positions_device_time ON positions(device_id, fix_time DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

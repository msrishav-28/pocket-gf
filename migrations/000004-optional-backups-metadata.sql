-- Up Migration

CREATE TABLE backup_settings (
  owner_id BIGINT PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  retention_count INTEGER NOT NULL DEFAULT 7 CHECK (retention_count BETWEEN 1 AND 365),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE backup_snapshots (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  snapshot_key TEXT NOT NULL CHECK (length(trim(snapshot_key)) BETWEEN 1 AND 200),
  byte_length BIGINT NOT NULL CHECK (byte_length > 0),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  record_counts JSONB NOT NULL CHECK (jsonb_typeof(record_counts) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, snapshot_key)
);

CREATE INDEX backup_snapshots_owner_created_idx
  ON backup_snapshots (owner_id, id DESC);

-- Down Migration

DROP TABLE backup_snapshots;
DROP TABLE backup_settings;

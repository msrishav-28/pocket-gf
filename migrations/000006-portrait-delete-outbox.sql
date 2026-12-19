-- Up Migration

CREATE TABLE portrait_delete_outbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  asset_id BIGINT NOT NULL,
  storage_driver TEXT NOT NULL CHECK (storage_driver IN ('local', 'vercel')),
  object_key TEXT NOT NULL CHECK (length(trim(object_key)) BETWEEN 1 AND 512),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_error TEXT,
  UNIQUE (owner_id, asset_id)
);

CREATE INDEX portrait_delete_outbox_owner_idx
  ON portrait_delete_outbox (owner_id, id ASC);

-- Down Migration

DROP TABLE portrait_delete_outbox;

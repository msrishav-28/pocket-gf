-- Up Migration

-- Composite unique constraints enable owner-and-conversation-scoped FKs from
-- generation_attempts and memory_suggestions without altering 000001.
ALTER TABLE messages
  ADD CONSTRAINT messages_owner_conversation_id_unique UNIQUE (owner_id, conversation_id, id);

ALTER TABLE conversation_memories
  ADD CONSTRAINT conversation_memories_owner_conversation_id_unique UNIQUE (owner_id, conversation_id, id);

CREATE TABLE provider_settings (
  owner_id BIGINT PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE,
  active_provider TEXT NOT NULL DEFAULT 'ollama' CHECK (active_provider IN ('ollama', 'openrouter')),
  ollama_base_url TEXT NOT NULL DEFAULT 'http://127.0.0.1:11434' CHECK (length(trim(ollama_base_url)) BETWEEN 1 AND 500),
  ollama_model TEXT CHECK (ollama_model IS NULL OR length(trim(ollama_model)) BETWEEN 1 AND 200),
  openrouter_model TEXT CHECK (openrouter_model IS NULL OR length(trim(openrouter_model)) BETWEEN 1 AND 200),
  openrouter_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  openrouter_prepaid_cap_numeric NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (openrouter_prepaid_cap_numeric >= 0),
  openrouter_spent_numeric NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (openrouter_spent_numeric >= 0),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE generation_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  conversation_id BIGINT NOT NULL,
  user_message_id BIGINT NOT NULL,
  assistant_message_id BIGINT,
  provider TEXT NOT NULL CHECK (provider IN ('ollama', 'openrouter')),
  model TEXT NOT NULL CHECK (length(trim(model)) BETWEEN 1 AND 200),
  status TEXT NOT NULL CHECK (status IN ('queued', 'streaming', 'completed', 'failed', 'interrupted', 'cancelled')),
  partial_content TEXT NOT NULL DEFAULT '' CHECK (length(partial_content) <= 64000),
  error_code TEXT CHECK (error_code IS NULL OR length(trim(error_code)) BETWEEN 1 AND 100),
  error_message TEXT CHECK (error_message IS NULL OR length(trim(error_message)) BETWEEN 1 AND 1000),
  cost_numeric NUMERIC(12, 6) CHECK (cost_numeric IS NULL OR cost_numeric >= 0),
  lease_expires_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, id),
  FOREIGN KEY (owner_id, conversation_id) REFERENCES conversations(owner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id, conversation_id, user_message_id) REFERENCES messages(owner_id, conversation_id, id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id, conversation_id, assistant_message_id) REFERENCES messages(owner_id, conversation_id, id) ON DELETE SET NULL (assistant_message_id)
);

CREATE UNIQUE INDEX generation_attempts_one_active_per_owner
  ON generation_attempts (owner_id)
  WHERE status IN ('queued', 'streaming');

CREATE INDEX generation_attempts_conversation_idx
  ON generation_attempts (owner_id, conversation_id, id DESC);

CREATE INDEX generation_attempts_lease_idx
  ON generation_attempts (status, lease_expires_at)
  WHERE status IN ('queued', 'streaming');

CREATE TABLE memory_suggestions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  conversation_id BIGINT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Core Bond', 'Shared Secret', 'Sensory Preference', 'Boundary & Desire', 'Recent Episode')),
  content TEXT NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 6000),
  emotional_weight SMALLINT NOT NULL CHECK (emotional_weight BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_memory_id BIGINT,
  generation_attempt_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMPTZ,
  FOREIGN KEY (owner_id, conversation_id) REFERENCES conversations(owner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id, conversation_id, approved_memory_id) REFERENCES conversation_memories(owner_id, conversation_id, id) ON DELETE SET NULL (approved_memory_id),
  FOREIGN KEY (owner_id, generation_attempt_id) REFERENCES generation_attempts(owner_id, id) ON DELETE SET NULL (generation_attempt_id),
  CHECK (
    (status = 'pending' AND approved_memory_id IS NULL AND reviewed_at IS NULL)
    OR (status = 'rejected' AND approved_memory_id IS NULL AND reviewed_at IS NOT NULL)
    OR (status = 'approved' AND reviewed_at IS NOT NULL)
  )
);

CREATE INDEX memory_suggestions_scope_idx
  ON memory_suggestions (owner_id, conversation_id, status, id DESC);

-- Append-only ledger of prepaid spend reservations, settlements, and pre-flight releases.
CREATE TABLE spend_ledger (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  generation_attempt_id BIGINT,
  provider TEXT NOT NULL CHECK (provider IN ('ollama', 'openrouter')),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('reserve', 'settle', 'release')),
  amount_numeric NUMERIC(12, 6) NOT NULL CHECK (amount_numeric >= 0),
  delta_numeric NUMERIC(12, 6) NOT NULL,
  note TEXT CHECK (note IS NULL OR length(trim(note)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id, generation_attempt_id) REFERENCES generation_attempts(owner_id, id) ON DELETE SET NULL (generation_attempt_id)
);

CREATE UNIQUE INDEX spend_ledger_attempt_entry_unique
  ON spend_ledger (owner_id, generation_attempt_id, entry_type)
  WHERE generation_attempt_id IS NOT NULL;

CREATE INDEX spend_ledger_owner_idx
  ON spend_ledger (owner_id, id DESC);

-- Tombstones record deleted characters/conversations so in-flight background work
-- cannot resurrect deleted threads or messages after a confirmed delete.
CREATE TABLE deletion_tombstones (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('character', 'conversation')),
  entity_id BIGINT NOT NULL CHECK (entity_id > 0),
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, entity_type, entity_id)
);

-- Down Migration

DROP TABLE deletion_tombstones;
DROP TABLE spend_ledger;
DROP TABLE memory_suggestions;
DROP TABLE generation_attempts;
DROP TABLE provider_settings;

ALTER TABLE conversation_memories
  DROP CONSTRAINT conversation_memories_owner_conversation_id_unique;

ALTER TABLE messages
  DROP CONSTRAINT messages_owner_conversation_id_unique;

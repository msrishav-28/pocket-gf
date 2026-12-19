-- Up Migration

CREATE TABLE owners (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auth_user_id TEXT NOT NULL UNIQUE CHECK (length(auth_user_id) BETWEEN 1 AND 128),
  singleton BOOLEAN NOT NULL DEFAULT TRUE UNIQUE CHECK (singleton),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE portrait_assets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  storage_driver TEXT NOT NULL CHECK (storage_driver IN ('local', 'vercel')),
  object_key TEXT NOT NULL UNIQUE CHECK (length(object_key) BETWEEN 1 AND 300),
  media_type TEXT NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_length BIGINT NOT NULL CHECK (byte_length BETWEEN 1 AND 3145728),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 4096),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 4096),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, id)
);

CREATE TABLE characters (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  seed_key TEXT,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  age SMALLINT NOT NULL CHECK (age >= 21),
  archetype TEXT NOT NULL CHECK (archetype IN ('traditional', 'shy', 'outgoing', 'sexy', 'seductive', 'playful', 'horny', 'edgy')),
  devotion SMALLINT NOT NULL CHECK (devotion BETWEEN 0 AND 100),
  boldness SMALLINT NOT NULL CHECK (boldness BETWEEN 0 AND 100),
  passion SMALLINT NOT NULL CHECK (passion BETWEEN 0 AND 100),
  command SMALLINT NOT NULL CHECK (command BETWEEN 0 AND 100),
  profile JSONB NOT NULL CHECK (jsonb_typeof(profile) = 'object'),
  portrait_seed_key TEXT CHECK (portrait_seed_key IN ('clara', 'yuki', 'sienna', 'valentina', 'delphine', 'chloe', 'nadia', 'roxy')),
  portrait_asset_id BIGINT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, id),
  UNIQUE (owner_id, seed_key),
  CHECK (num_nonnulls(portrait_seed_key, portrait_asset_id) = 1),
  FOREIGN KEY (owner_id, portrait_asset_id) REFERENCES portrait_assets(owner_id, id)
);
CREATE INDEX characters_portrait_asset_idx ON characters (owner_id, portrait_asset_id) WHERE portrait_asset_id IS NOT NULL;

CREATE TABLE conversations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  character_id BIGINT NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  scene_title TEXT NOT NULL CHECK (length(trim(scene_title)) BETWEEN 1 AND 200),
  scene_setting TEXT NOT NULL CHECK (length(trim(scene_setting)) BETWEEN 1 AND 12000),
  user_role TEXT NOT NULL CHECK (length(trim(user_role)) BETWEEN 1 AND 500),
  intensity SMALLINT NOT NULL CHECK (intensity BETWEEN 1 AND 5),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  next_message_sequence BIGINT NOT NULL DEFAULT 1 CHECK (next_message_sequence > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, id),
  FOREIGN KEY (owner_id, character_id) REFERENCES characters(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX conversations_character_idx ON conversations (owner_id, character_id, id DESC);

CREATE TABLE messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  conversation_id BIGINT NOT NULL,
  sequence BIGINT NOT NULL CHECK (sequence > 0),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 64000),
  client_request_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id, conversation_id) REFERENCES conversations(owner_id, id) ON DELETE CASCADE,
  UNIQUE (conversation_id, sequence),
  UNIQUE (owner_id, client_request_id),
  CHECK ((role = 'user' AND client_request_id IS NOT NULL) OR (role = 'assistant' AND client_request_id IS NULL))
);

CREATE TABLE conversation_memories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  conversation_id BIGINT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Core Bond', 'Shared Secret', 'Sensory Preference', 'Boundary & Desire', 'Recent Episode')),
  content TEXT NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 6000),
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  emotional_weight SMALLINT NOT NULL CHECK (emotional_weight BETWEEN 1 AND 100),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'story')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id, conversation_id) REFERENCES conversations(owner_id, id) ON DELETE CASCADE
);
CREATE INDEX conversation_memories_scope_idx ON conversation_memories (owner_id, conversation_id, id);

-- Down Migration

DROP TABLE conversation_memories;
DROP TABLE messages;
DROP TABLE conversations;
DROP TABLE characters;
DROP TABLE portrait_assets;
DROP TABLE owners;

-- Up Migration

ALTER TABLE provider_settings
  ADD COLUMN openrouter_provider TEXT CHECK (openrouter_provider IS NULL OR length(trim(openrouter_provider)) BETWEEN 1 AND 120);

-- Down Migration

ALTER TABLE provider_settings
  DROP COLUMN openrouter_provider;

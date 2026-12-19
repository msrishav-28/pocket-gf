-- Up Migration

ALTER TABLE session
  ADD COLUMN "twoFactorVerified" BOOLEAN NOT NULL DEFAULT FALSE;

-- Down Migration

ALTER TABLE session
  DROP COLUMN "twoFactorVerified";

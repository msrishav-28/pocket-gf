-- Up Migration

-- Better Auth core tables and twoFactor plugin table using Better Auth's default
-- PostgreSQL identifier casing ("user", "twoFactor", camelCase quoted columns).
CREATE TABLE "user" (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  email TEXT NOT NULL UNIQUE CHECK (length(trim(email)) BETWEEN 3 AND 320),
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE session (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE CHECK (length(token) BETWEEN 16 AND 512),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX session_user_id_idx ON session ("userId", "expiresAt" DESC);

CREATE TABLE account (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accountId" TEXT NOT NULL CHECK (length("accountId") BETWEEN 1 AND 256),
  "providerId" TEXT NOT NULL CHECK (length("providerId") BETWEEN 1 AND 128),
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("providerId", "accountId")
);
CREATE INDEX account_user_id_idx ON account ("userId");

CREATE TABLE verification (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  identifier TEXT NOT NULL CHECK (length(identifier) BETWEEN 1 AND 320),
  value TEXT NOT NULL CHECK (length(value) BETWEEN 1 AND 2048),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX verification_identifier_idx ON verification (identifier, "expiresAt" DESC);

CREATE TABLE "twoFactor" (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 128),
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  secret TEXT NOT NULL CHECK (length(secret) BETWEEN 1 AND 512),
  "backupCodes" TEXT NOT NULL CHECK (length("backupCodes") BETWEEN 1 AND 8192),
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  "failedVerificationCount" INTEGER NOT NULL DEFAULT 0 CHECK ("failedVerificationCount" >= 0),
  "lockedUntil" TIMESTAMPTZ
);
CREATE INDEX two_factor_user_id_idx ON "twoFactor" ("userId");
CREATE INDEX two_factor_secret_idx ON "twoFactor" (secret);

ALTER TABLE owners
  ADD COLUMN age_declared_21_plus BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN two_factor_enforced BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT owners_auth_user_id_fkey
    FOREIGN KEY (auth_user_id) REFERENCES "user"(id) ON DELETE CASCADE;

-- Down Migration

ALTER TABLE owners
  DROP CONSTRAINT owners_auth_user_id_fkey,
  DROP COLUMN two_factor_enforced,
  DROP COLUMN age_declared_21_plus;

DROP TABLE "twoFactor";
DROP TABLE verification;
DROP TABLE account;
DROP TABLE session;
DROP TABLE "user";

-- Een account heeft één ruimte. Van een passkey staat hier alleen het openbare deel.
CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, space TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
CREATE TABLE passkeys (id TEXT PRIMARY KEY, account TEXT NOT NULL, spki TEXT NOT NULL, alg INTEGER NOT NULL, counter INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE INDEX passkeys_account ON passkeys (account);
CREATE TABLE challenges (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, account TEXT, expires INTEGER NOT NULL);

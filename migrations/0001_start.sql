CREATE TABLE spaces (id TEXT PRIMARY KEY, seq INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE devices (token_hash TEXT PRIMARY KEY, space TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE pairs (code_hash TEXT PRIMARY KEY, space TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE items (
  space TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL, remind INTEGER, PRIMARY KEY (space, id)
) WITHOUT ROWID;
CREATE INDEX items_seq ON items (space, seq);
CREATE INDEX items_remind ON items (remind) WHERE remind IS NOT NULL;
CREATE TABLE subs (endpoint TEXT PRIMARY KEY, token_hash TEXT NOT NULL, space TEXT NOT NULL);
CREATE INDEX subs_space ON subs (space);

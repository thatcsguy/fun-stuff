-- One row per save. key is a hash of a hash of the player's code, so the table alone opens nothing.
CREATE TABLE IF NOT EXISTS saves (
  key  TEXT PRIMARY KEY,
  rev  INTEGER NOT NULL,   -- goes up by one with every upload
  tag  TEXT NOT NULL,      -- random, made by the uploader, so it can recognise its own upload when the answer got lost
  at   INTEGER NOT NULL,   -- when, in milliseconds
  data TEXT NOT NULL       -- the save: "j:" plain, "g:" gzip in base64
);

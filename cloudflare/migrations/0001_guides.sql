CREATE TABLE beryndia_guides (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 100),
  title TEXT NOT NULL CHECK (length(title) <= 100 AND length(trim(title)) > 0),
  author TEXT NOT NULL CHECK (length(author) <= 40 AND length(trim(author)) > 0),
  class_id TEXT NOT NULL DEFAULT '' CHECK (length(class_id) <= 100),
  body TEXT NOT NULL CHECK (length(body) <= 6000 AND length(trim(body)) > 0),
  strength INTEGER CHECK (strength BETWEEN 0 AND 9007199254740991),
  agility INTEGER CHECK (agility BETWEEN 0 AND 9007199254740991),
  adventure INTEGER CHECK (adventure BETWEEN 0 AND 9007199254740991),
  created_at TEXT NOT NULL
) STRICT;

CREATE INDEX beryndia_guides_created_idx ON beryndia_guides (created_at DESC, id DESC);

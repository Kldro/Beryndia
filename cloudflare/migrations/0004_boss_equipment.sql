CREATE TABLE beryndia_guides_new (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 100),
  title TEXT NOT NULL CHECK (length(title) <= 100 AND length(trim(title)) > 0),
  author TEXT NOT NULL CHECK (length(author) <= 40 AND length(trim(author)) > 0),
  class_id TEXT NOT NULL DEFAULT '' CHECK (length(class_id) <= 100),
  body TEXT NOT NULL CHECK (length(body) <= 6000 AND length(trim(body)) > 0),
  strength INTEGER CHECK (strength BETWEEN 0 AND 9007199254740991),
  agility INTEGER CHECK (agility BETWEEN 0 AND 9007199254740991),
  adventure INTEGER CHECK (adventure BETWEEN 0 AND 9007199254740991),
  created_at TEXT NOT NULL,
  equipment_catalog TEXT CHECK (equipment_catalog IS NULL OR equipment_catalog IN ('weapons', 'relics', 'rifts', 'bosses')),
  equipment_id TEXT CHECK (
    (equipment_catalog IS NULL AND equipment_id IS NULL)
    OR (
      equipment_catalog IS NOT NULL
      AND equipment_id IS NOT NULL
      AND length(equipment_id) BETWEEN 1 AND 100
      AND (equipment_catalog <> 'weapons' OR class_id = '')
    )
  )
) STRICT;

INSERT INTO beryndia_guides_new (
  id, title, author, class_id, body, strength, agility, adventure, created_at, equipment_catalog, equipment_id
)
SELECT
  id, title, author, class_id, body, strength, agility, adventure, created_at, equipment_catalog, equipment_id
FROM beryndia_guides;

DROP TABLE beryndia_guides;
ALTER TABLE beryndia_guides_new RENAME TO beryndia_guides;
CREATE INDEX beryndia_guides_created_idx ON beryndia_guides (created_at DESC, id DESC);

ALTER TABLE beryndia_guides ADD COLUMN equipment_catalog TEXT
  CHECK (equipment_catalog IS NULL OR equipment_catalog IN ('weapons', 'relics', 'rifts'));

ALTER TABLE beryndia_guides ADD COLUMN equipment_id TEXT
  CHECK (
    (equipment_catalog IS NULL AND equipment_id IS NULL)
    OR (
      equipment_catalog IS NOT NULL
      AND equipment_id IS NOT NULL
      AND length(equipment_id) BETWEEN 1 AND 100
      AND (equipment_catalog <> 'weapons' OR class_id = '')
    )
  );

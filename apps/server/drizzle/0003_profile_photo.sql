ALTER TABLE players ADD COLUMN photo_id uuid, ADD COLUMN photo_png bytea,
  ADD CONSTRAINT photo_size CHECK (octet_length(photo_png) <= 110000);

ALTER TABLE players ADD COLUMN family boolean NOT NULL DEFAULT false;
--> statement-breakpoint
UPDATE players SET family = true WHERE normalized IN ('cole', 'sara', 'радан');

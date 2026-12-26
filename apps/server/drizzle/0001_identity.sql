ALTER TABLE players ADD COLUMN owner boolean NOT NULL DEFAULT false,
 ADD COLUMN avatar text CHECK(avatar IN ('hearts','diamonds','spades','clubs'));
--> statement-breakpoint
CREATE UNIQUE INDEX one_club_owner ON players (owner) WHERE owner;
--> statement-breakpoint
CREATE INDEX invitations_open ON invitations (issuer,expires_at) WHERE revoked_at IS NULL AND remaining>0;

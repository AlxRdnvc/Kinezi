CREATE TABLE players (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 24),
 normalized text NOT NULL UNIQUE CHECK(length(normalized)>0),
 recovery_digest text UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 disabled_at timestamptz
);
--> statement-breakpoint
CREATE TABLE sessions (
 digest text PRIMARY KEY,
 player_id uuid NOT NULL REFERENCES players,
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
--> statement-breakpoint
CREATE INDEX sessions_player ON sessions(player_id);
--> statement-breakpoint
CREATE TABLE game_tables (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 host uuid NOT NULL REFERENCES players,
 request_id uuid NOT NULL,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 status text NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','playing','closed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(host,request_id)
);
--> statement-breakpoint
CREATE TABLE invitations (
 digest text PRIMARY KEY,
 id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 issuer uuid NOT NULL REFERENCES players,
 kind text NOT NULL CHECK(kind IN ('club','table')),
 table_id uuid REFERENCES game_tables,
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 remaining integer NOT NULL CHECK(remaining>=0),
 CHECK((kind='table')=(table_id IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE table_seats (
 table_id uuid NOT NULL REFERENCES game_tables,
 seat smallint NOT NULL CHECK(seat BETWEEN 0 AND 2),
 player_id uuid NOT NULL REFERENCES players,
 ready boolean NOT NULL DEFAULT false,
 PRIMARY KEY(table_id,seat),
 UNIQUE(table_id,player_id)
);
--> statement-breakpoint
CREATE TABLE matches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 table_id uuid NOT NULL REFERENCES game_tables,
 request_id uuid NOT NULL,
 status text NOT NULL DEFAULT 'playing' CHECK(status IN ('playing','finished','abandoned')),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND snapshot @> '{"schema":1}'),
 created_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz,
 UNIQUE(table_id,request_id),
 CHECK((status='playing')=(closed_at IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_live_match ON matches(table_id) WHERE status='playing';
--> statement-breakpoint
CREATE TABLE match_actions (
 match_id uuid NOT NULL REFERENCES matches,
 action_id uuid NOT NULL,
 actor uuid NOT NULL REFERENCES players,
 version integer NOT NULL CHECK(version>0),
 deal smallint NOT NULL CHECK(deal BETWEEN 1 AND 9),
 fingerprint text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(match_id,action_id),
 UNIQUE(match_id,version)
);
--> statement-breakpoint
CREATE TABLE deal_results (
 match_id uuid NOT NULL REFERENCES matches,
 deal smallint NOT NULL CHECK(deal BETWEEN 1 AND 9),
 player_id uuid NOT NULL REFERENCES players,
 seat smallint NOT NULL CHECK(seat BETWEEN 0 AND 2),
 points smallint NOT NULL CHECK(points BETWEEN 0 AND 16),
 PRIMARY KEY(match_id,deal,player_id),
 UNIQUE(match_id,deal,seat)
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_deal_winner ON deal_results(match_id,deal) WHERE points=0;

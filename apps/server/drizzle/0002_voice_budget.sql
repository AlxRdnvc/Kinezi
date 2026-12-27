CREATE TABLE voice_budget (
  month_utc text PRIMARY KEY,
  reserved_bytes integer NOT NULL CHECK (reserved_bytes BETWEEN 0 AND 500000000)
);

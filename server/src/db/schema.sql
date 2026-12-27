CREATE TABLE IF NOT EXISTS matches (
  id       text PRIMARY KEY,
  last_seq integer NOT NULL DEFAULT 0,   -- number of the newest ball
  state    jsonb                          -- where the match is now, so a restart can carry on
);
CREATE TABLE IF NOT EXISTS balls (
  match_id text    NOT NULL REFERENCES matches(id),
  seq      integer NOT NULL,
  data     jsonb   NOT NULL,
  PRIMARY KEY (match_id, seq)             -- a seq can never be saved twice
);
CREATE TABLE IF NOT EXISTS users (
  id            serial PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin'))
);
CREATE TABLE IF NOT EXISTS predictions (
  user_id  integer NOT NULL REFERENCES users(id),
  match_id text    NOT NULL REFERENCES matches(id),
  cycle    integer NOT NULL,              -- which restart of the demo match
  innings  integer NOT NULL,
  over_no  integer NOT NULL,
  bucket   text    NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
  points   integer,                       -- empty until the over finishes (stays empty if cut short)
  PRIMARY KEY (user_id, match_id, cycle, innings, over_no)   -- one guess per fan per over
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id         serial PRIMARY KEY,
  match_id   text NOT NULL REFERENCES matches(id),
  user_id    integer NOT NULL REFERENCES users(id),
  name       text NOT NULL,
  text       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint text PRIMARY KEY,
  user_id  integer NOT NULL REFERENCES users(id),
  data     jsonb   NOT NULL
);
ALTER TABLE matches ADD COLUMN IF NOT EXISTS pitch text NOT NULL DEFAULT 'balanced';
CREATE TABLE IF NOT EXISTS players (
  name    text PRIMARY KEY,
  team    text NOT NULL,
  batting integer NOT NULL,   -- 0 to 100
  bowling integer NOT NULL
);
ALTER TABLE predictions ADD COLUMN IF NOT EXISTS runs integer;       -- what really came in that over
ALTER TABLE predictions ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;   -- the over was not completed
CREATE INDEX IF NOT EXISTS balls_by_match ON balls (match_id, ((data->>'cycle')::int), ((data->>'innings')::int));
CREATE INDEX IF NOT EXISTS predictions_by_over ON predictions (match_id, cycle, innings, over_no);
INSERT INTO matches (id) VALUES ('demo') ON CONFLICT DO NOTHING;

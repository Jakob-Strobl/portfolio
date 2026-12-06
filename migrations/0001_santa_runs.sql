-- Santa's mission records: one row for each level a player finished, cleared or lost, sent by the game for checking
-- later. See docs/deployment.md, "Keep game records", and src/server/santa-runs.ts.

CREATE TABLE IF NOT EXISTS santa_runs (
  id INTEGER PRIMARY KEY,
  -- The record's own random id, made by the browser, so a record sent twice is kept once.
  run_key TEXT NOT NULL UNIQUE,
  -- When the site took it, as an ISO time, in UTC.
  received_at TEXT NOT NULL,
  mission TEXT NOT NULL,
  -- The site version that played it. A record replays only with that version's rules.
  version TEXT NOT NULL,
  seed INTEGER NOT NULL,
  level INTEGER NOT NULL,
  -- The day of a daily yard, as YYYY-MM-DD, or NULL for an ordinary run.
  daily TEXT,
  -- A random id the browser made once and keeps. Nothing else says who played.
  device TEXT NOT NULL,
  -- Where the level started, and every input, as the game encodes them (JSON, and text).
  start_state TEXT NOT NULL,
  inputs TEXT NOT NULL,
  steps INTEGER NOT NULL,
  -- What the game said came of it: how it ended, the score, the medal, and where it left the run (JSON).
  outcome TEXT NOT NULL CHECK (outcome IN ('cleared', 'over')),
  reason TEXT,
  score INTEGER NOT NULL,
  medal TEXT,
  end_state TEXT NOT NULL,
  -- Whether a replay has checked it yet, and what it found.
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'verified', 'rejected')),
  note TEXT,
  verified_at TEXT
);

-- The best of a day's daily yard, checked or not.
CREATE INDEX IF NOT EXISTS santa_runs_daily_best ON santa_runs (mission, daily, status, score DESC)
  WHERE daily IS NOT NULL;

-- What is still to be checked.
CREATE INDEX IF NOT EXISTS santa_runs_unverified ON santa_runs (device, seed, id)
  WHERE status = 'unverified';

-- How many records the site has taken today: from each device, and from everyone ('*'). Old days are cleared out
-- by the SQL the verifier writes.
CREATE TABLE IF NOT EXISTS santa_run_quota (
  day TEXT NOT NULL,
  device TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (day, device)
);

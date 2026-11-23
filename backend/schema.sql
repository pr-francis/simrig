-- SimRig database schema.
-- The proposal's tables plus the two-day additions:
--   cars.model_path, cars.palette, tracks.centreline_path and reference_laps.
-- Times are local lab time stored as text, 'YYYY-MM-DDTHH:MM' for bookings,
-- so plain string comparison orders them correctly.

PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS reference_laps;
DROP TABLE IF EXISTS lap_times;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS cars;
DROP TABLE IF EXISTS tracks;
DROP TABLE IF EXISTS rigs;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'staff')),
  created_at    TEXT    NOT NULL
);

CREATE TABLE rigs (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL UNIQUE,
  setup_type TEXT    NOT NULL CHECK (setup_type IN ('single', 'triple', 'vr')),
  has_vr     INTEGER NOT NULL DEFAULT 0 CHECK (has_vr IN (0, 1)),
  screens    INTEGER NOT NULL CHECK (screens BETWEEN 0 AND 3),
  spec       TEXT    NOT NULL DEFAULT '',
  status     TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance')),
  CHECK (setup_type <> 'vr' OR has_vr = 1)
);

CREATE TABLE tracks (
  id              INTEGER PRIMARY KEY,
  name            TEXT NOT NULL UNIQUE,
  country         TEXT NOT NULL,
  length_km       REAL NOT NULL CHECK (length_km > 0),
  centreline_path TEXT  -- empty until the full plan
);

CREATE TABLE cars (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  class      TEXT NOT NULL,
  model_path TEXT,  -- a .glb under frontend/public, NULL until the car has a model
  palette    TEXT   -- JSON list of hex colours
);

CREATE TABLE bookings (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  rig_id     INTEGER NOT NULL REFERENCES rigs(id),
  start_time TEXT    NOT NULL,
  end_time   TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'booked'
             CHECK (status IN ('booked', 'checked_in', 'completed', 'no_show', 'cancelled')),
  created_at TEXT    NOT NULL,
  CHECK (end_time > start_time)
);
CREATE INDEX idx_bookings_rig_start  ON bookings (rig_id, start_time);
CREATE INDEX idx_bookings_user_start ON bookings (user_id, start_time);

CREATE TABLE lap_times (
  id          INTEGER PRIMARY KEY,
  booking_id  INTEGER NOT NULL REFERENCES bookings(id),
  track_id    INTEGER NOT NULL REFERENCES tracks(id),
  car_id      INTEGER NOT NULL REFERENCES cars(id),
  lap_ms      INTEGER NOT NULL CHECK (lap_ms > 0),
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  recorded_at TEXT    NOT NULL
);
CREATE INDEX idx_lap_times_board   ON lap_times (track_id, car_id, lap_ms);
CREATE INDEX idx_lap_times_booking ON lap_times (booking_id);

CREATE TABLE reference_laps (
  id          INTEGER PRIMARY KEY,
  track_id    INTEGER NOT NULL REFERENCES tracks(id),
  driver_code TEXT    NOT NULL,   -- e.g. LEC
  season      INTEGER NOT NULL,
  lap_ms      INTEGER NOT NULL,
  ghost_path  TEXT                -- NULL now; build_ghosts.py fills it later
);

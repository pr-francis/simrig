-- SimRig seed data.
-- Demo logins (development only, documented in README.md):
--   staff@simrig.test  / simrig-staff
--   player@simrig.test / simrig-player
-- The other users are demo drivers that own past sessions and laps so the
-- leaderboard is not empty. Their password hash is '!', which never matches,
-- so nobody can log in as them.

INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES
  (1, 'Lab Staff',     'staff@simrig.test',  'pbkdf2:sha256:600000$KXjJvSLCIqdJ5HtW$c883a8c14ecdfe9fd3e9e6c70136cecf7b9ea8b978b737bd66ef17afe330f52b', 'staff',  '2026-09-28T10:00:00'),
  (2, 'Demo Player',   'player@simrig.test', 'pbkdf2:sha256:600000$YpYztt9emaA6wE5g$8605274d5bd57ead6919d236828ad2d5130e0bf7bc3e9f89c2ad083ed07883c8', 'player', '2026-09-28T10:00:00'),
  (3, 'Omar Hassan',   'omar.hassan@simrig.test',   '!', 'player', '2026-09-28T10:00:00'),
  (4, 'Salma Khaled',  'salma.khaled@simrig.test',  '!', 'player', '2026-09-28T10:00:00'),
  (5, 'Youssef Adel',  'youssef.adel@simrig.test',  '!', 'player', '2026-09-28T10:00:00'),
  (6, 'Nour Ezzat',    'nour.ezzat@simrig.test',    '!', 'player', '2026-09-28T10:00:00'),
  (7, 'Karim Mansour', 'karim.mansour@simrig.test', '!', 'player', '2026-09-28T10:00:00'),
  (8, 'Mariam Samir',  'mariam.samir@simrig.test',  '!', 'player', '2026-09-28T10:00:00'),
  (9, 'Hana Fawzy',    'hana.fawzy@simrig.test',    '!', 'player', '2026-09-28T10:00:00');

-- Six rigs across single, triple and VR. Rig 4 is a triple-screen rig that
-- also has a VR headset; rig 2 is in maintenance and cannot be booked.
INSERT INTO rigs (id, name, setup_type, has_vr, screens, spec, status) VALUES
  (1, 'Parabolica', 'single', 0, 1, '8 Nm direct-drive wheel, load-cell pedals, 34-inch ultrawide',            'active'),
  (2, 'Copse',      'single', 0, 1, '8 Nm direct-drive wheel, two-pedal set, 32-inch curved screen',          'maintenance'),
  (3, 'Eau Rouge',  'triple', 0, 3, '15 Nm direct-drive wheel, hydraulic pedals, triple 32-inch screens',      'active'),
  (4, '130R',       'triple', 1, 3, '12 Nm direct-drive wheel, load-cell pedals, triple 27-inch screens and VR headset', 'active'),
  (5, 'Ascari',     'vr',     1, 0, '12 Nm direct-drive wheel, load-cell pedals, VR headset',                  'active'),
  (6, 'Casino',     'vr',     1, 0, '20 Nm direct-drive wheel, motion seat, VR headset',                       'active');

INSERT INTO tracks (id, name, country, length_km, centreline_path) VALUES
  (1, 'Monza',             'Italy',   5.793, NULL),
  (2, 'Spa-Francorchamps', 'Belgium', 7.004, NULL),
  (3, 'Suzuka',            'Japan',   5.807, NULL);

-- Each car is drawn in the home-page garage from a model file in frontend/public/models,
-- named as the browser fetches it: /models/<file>, never a path on disk. A car whose file is
-- missing or fails to load shows its class's built-in design instead
-- (frontend/src/scenes/cars). A NULL palette keeps the model's own paint and shows no
-- swatches. Steps and the #rotate, #length, #hide and #paint options: docs/CAR_MODELS.md.
INSERT INTO cars (id, name, class, model_path, palette) VALUES
  (1, 'Porsche Carrera GT',   'GT',   '/models/2004_porsche_carrera_gt.glb#metal=0.55',        '["#9fa3a8", "#d50000", "#0e1013"]'),
  (2, 'Pagani Zonda F',       'Road', '/models/2005_pagani_zonda_f.glb',                       NULL),
  (3, 'BMW M3 GTR',           'GT',   '/models/2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb',     NULL),
  (4, 'Lamborghini Countach', 'Road', '/models/2021_lamborghini_countach_lpi_800-4.glb',       NULL);

-- Real Formula 1 pole laps from the 2025 season, typed in by hand.
-- Sources are listed on the /credits page and in docs/ASSETS.md.
INSERT INTO reference_laps (id, track_id, driver_code, season, lap_ms, ghost_path) VALUES
  (1, 1, 'VER', 2025,  78792, NULL),  -- Italian GP qualifying, 1:18.792
  (2, 2, 'NOR', 2025, 100562, NULL),  -- Belgian GP qualifying, 1:40.562
  (3, 3, 'VER', 2025,  86983, NULL);  -- Japanese GP qualifying, 1:26.983

-- Past sessions for the demo drivers (all before the seed date).
INSERT INTO bookings (id, user_id, rig_id, start_time, end_time, status, created_at) VALUES
  ( 1, 3, 3, '2026-10-06T18:00', '2026-10-06T19:00', 'completed', '2026-10-01T12:00:00'),
  ( 2, 4, 1, '2026-10-07T17:00', '2026-10-07T18:30', 'completed', '2026-10-02T09:30:00'),
  ( 3, 5, 5, '2026-10-09T19:00', '2026-10-09T20:00', 'completed', '2026-10-05T20:10:00'),
  ( 4, 6, 4, '2026-10-12T16:00', '2026-10-12T17:00', 'completed', '2026-10-08T11:45:00'),
  ( 5, 7, 6, '2026-10-14T20:00', '2026-10-14T21:00', 'completed', '2026-10-10T18:20:00'),
  ( 6, 8, 3, '2026-10-16T12:00', '2026-10-16T13:00', 'completed', '2026-10-12T13:05:00'),
  ( 7, 9, 1, '2026-10-19T15:00', '2026-10-19T16:00', 'completed', '2026-10-15T16:40:00'),
  ( 8, 4, 3, '2026-10-21T18:00', '2026-10-21T20:00', 'completed', '2026-10-18T10:15:00'),
  ( 9, 3, 4, '2026-10-23T19:00', '2026-10-23T20:30', 'completed', '2026-10-20T21:00:00'),
  (10, 5, 6, '2026-10-27T18:30', '2026-10-27T19:30', 'completed', '2026-10-24T17:25:00'),
  (11, 6, 5, '2026-10-29T17:00', '2026-10-29T18:00', 'completed', '2026-10-26T08:50:00'),
  (12, 8, 4, '2026-11-02T16:00', '2026-11-02T17:00', 'completed', '2026-10-30T14:35:00'),
  (13, 7, 3, '2026-11-04T19:00', '2026-11-04T20:00', 'completed', '2026-11-01T19:10:00'),
  (14, 3, 1, '2026-11-06T18:00', '2026-11-06T19:00', 'completed', '2026-11-03T22:05:00'),
  (15, 8, 5, '2026-11-09T14:00', '2026-11-09T15:00', 'completed', '2026-11-05T12:00:00'),
  (16, 6, 6, '2026-11-11T20:00', '2026-11-11T21:30', 'completed', '2026-11-07T09:40:00'),
  (17, 4, 4, '2026-11-13T18:00', '2026-11-13T19:00', 'completed', '2026-11-10T15:15:00'),
  (18, 5, 3, '2026-11-16T17:30', '2026-11-16T18:30', 'completed', '2026-11-12T18:55:00'),
  (19, 9, 5, '2026-11-18T19:00', '2026-11-18T20:00', 'completed', '2026-11-14T11:30:00'),
  (20, 7, 1, '2026-11-19T18:00', '2026-11-19T19:00', 'no_show',   '2026-11-16T10:05:00'),
  (21, 9, 6, '2026-11-20T16:00', '2026-11-20T17:00', 'cancelled', '2026-11-17T13:20:00');

-- Laps recorded by staff (user 1) during those sessions.
-- Tracks: 1 Monza, 2 Spa-Francorchamps, 3 Suzuka.
-- Cars: 1 Porsche Carrera GT, 2 Pagani Zonda F, 3 BMW M3 GTR, 4 Lamborghini Countach. The BMW has most of the laps: the home page shows its leaderboards.
INSERT INTO lap_times (id, booking_id, track_id, car_id, lap_ms, recorded_by, recorded_at) VALUES
  ( 1,  1, 1, 3,  81032, 1, '2026-10-06T18:20:00'),
  ( 2,  1, 1, 3,  80418, 1, '2026-10-06T18:41:00'),
  ( 3,  2, 1, 3,  82105, 1, '2026-10-07T17:25:00'),
  ( 4,  2, 1, 3,  81540, 1, '2026-10-07T17:52:00'),
  ( 5,  2, 1, 3,  80977, 1, '2026-10-07T18:14:00'),
  ( 6,  3, 1, 3,  81663, 1, '2026-10-09T19:22:00'),
  ( 7,  3, 3, 3,  89854, 1, '2026-10-09T19:48:00'),
  ( 8,  4, 1, 3,  83012, 1, '2026-10-12T16:18:00'),
  ( 9,  4, 1, 3,  82340, 1, '2026-10-12T16:44:00'),
  (10,  5, 1, 3,  83118, 1, '2026-10-14T20:26:00'),
  (11,  5, 2, 3, 105660, 1, '2026-10-14T20:51:00'),
  (12,  6, 1, 3,  85230, 1, '2026-10-16T12:17:00'),
  (13,  6, 1, 3,  84506, 1, '2026-10-16T12:39:00'),
  (14,  7, 1, 3,  86874, 1, '2026-10-19T15:31:00'),
  (15,  7, 2, 3, 109731, 1, '2026-10-19T15:54:00'),
  (16,  8, 2, 3, 103208, 1, '2026-10-21T18:35:00'),
  (17,  8, 3, 3,  91996, 1, '2026-10-21T19:28:00'),
  (18,  9, 2, 3, 104400, 1, '2026-10-23T19:21:00'),
  (19,  9, 2, 3, 103915, 1, '2026-10-23T19:44:00'),
  (20,  9, 3, 3,  90117, 1, '2026-10-23T20:16:00'),
  (21, 10, 2, 3, 106122, 1, '2026-10-27T19:02:00'),
  (22, 11, 3, 3,  91402, 1, '2026-10-29T17:37:00'),
  (23, 12, 3, 3,  93780, 1, '2026-11-02T16:41:00'),
  (24, 13, 3, 3,  94215, 1, '2026-11-04T19:24:00'),
  (25, 13, 1, 2, 107902, 1, '2026-11-04T19:50:00'),
  (26, 14, 1, 2, 108344, 1, '2026-11-06T18:22:00'),
  (27, 14, 2, 1, 124881, 1, '2026-11-06T18:49:00'),
  (28, 15, 1, 2, 109910, 1, '2026-11-09T14:33:00'),
  (29, 16, 1, 2, 111207, 1, '2026-11-11T20:29:00'),
  (30, 16, 2, 1, 126507, 1, '2026-11-11T21:06:00'),
  (31, 17, 2, 2, 138640, 1, '2026-11-13T18:27:00'),
  (32, 17, 3, 1, 110392, 1, '2026-11-13T18:52:00'),
  (33, 18, 2, 2, 139733, 1, '2026-11-16T18:05:00'),
  (34, 19, 2, 2, 142015, 1, '2026-11-18T19:38:00');

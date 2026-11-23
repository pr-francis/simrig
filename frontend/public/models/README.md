# Car model files go here

Put each `.glb` (or a `.gltf` folder) in this folder, then point its car's `model_path` in
`backend/seed.sql` at `/models/<file>` and run `python -m flask --app backend.app init-db`.

The full steps, the `#rotate`, `#length`, `#hide` and `#paint` options, and how to read the
`[SimRig garage]` console line are in `docs/CAR_MODELS.md`.

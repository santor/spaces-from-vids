# Tooling spike notes (Milestone 0)

Machine: Apple Silicon (arm64), macOS. Installed via Homebrew (`brew` 5.1.0) plus a
prebuilt Brush release binary (no Rust toolchain was installed/needed on this Mac).

## Versions

- ffmpeg: `ffmpeg version 9.0.1 Copyright (c) 2000-2026 the FFmpeg developers` (brew package `ffmpeg 9.0.1`)
- colmap: `COLMAP 4.1.1 (Commit Unknown on Unknown without CUDA)` (brew package `colmap 4.1.1_3`) — built without CUDA, as expected on Apple Silicon (no NVIDIA GPU); COLMAP falls back to CPU/Metal-backed paths.
- brush: `brush-cli 0.3.0`, from the `v0.3.0` GitHub release of https://github.com/ArthurBrussee/brush, asset `brush-app-aarch64-apple-darwin.tar.xz` (sha256 verified against the release's published `.sha256` file). No macOS `cargo install` was needed since a prebuilt Apple Silicon binary exists.

### Install commands used

```bash
brew install ffmpeg colmap

# Brush: prebuilt binary (no Rust toolchain present on this machine)
gh release download v0.3.0 --repo ArthurBrussee/brush \
  --pattern "brush-app-aarch64-apple-darwin.tar.xz*"
shasum -a 256 -c brush-app-aarch64-apple-darwin.tar.xz.sha256   # verified OK
tar -xJf brush-app-aarch64-apple-darwin.tar.xz
cp brush-app-aarch64-apple-darwin/brush_app ~/.local/bin/brush
chmod +x ~/.local/bin/brush
```

Brush binary location: `~/.local/bin/brush` (already on PATH for this user's shell).
Note the release archive contains a binary named `brush_app`, not `brush` — it was
copied and renamed to `brush` so downstream scripts can invoke it as `brush`.

## Brush CLI flags (verified via `brush --help`)

- dataset path: **positional argument** `[PATH_OR_URL]` — i.e. `brush <path-or-url> [OPTIONS]`. This is **not** a flag.
- training steps flag: `--total-steps <TOTAL_STEPS>` (default: `30000`) — matches the plan's guess.
- export path flag: `--export-path <EXPORT_PATH>` (default: `.`, the cwd) — matches the plan's guess.
- export name flag: `--export-name <EXPORT_NAME>` (default: `export_{iter}.ply`) — matches the plan's guess.

**Discrepancy vs. the plan:** the plan's skeleton allowed for the dataset path to be
either "positional or flag." It is confirmed **positional** (`PATH_OR_URL`), not a
`--dataset-path`/`--data` style flag. The other three flag names
(`--total-steps`, `--export-path`, `--export-name`) are exactly as the plan guessed.
Task 8's `BRUSH_ARGS` should invoke Brush as:

```bash
brush <dataset_path> --total-steps <N> --export-path <dir> --export-name <name> [--with-viewer]
```

Other relevant flags discovered (not required by the plan, but useful for Task 8/2):
- `--with-viewer` spawns a viewer to visualize training (headless CLI runs omit this).
- `--max-splats <N>` (default `10000000`) caps splat count.
- `--export-every <N>` (default `5000`) controls export frequency during training.
- `--eval-save-to-disk` saves rendered eval images (uses `--export-path`).

Full `brush --help` output was captured during this spike (not reproduced in full
here to keep this doc focused, but all four required flags above were read directly
from that output, verbatim).

## Manual pipeline run (Task 2)

(timings and findings go here)

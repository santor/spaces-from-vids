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

Machine: MacBook Pro, Apple M1 Pro, 32 GB RAM, macOS. Source video: `spike/room.mov`
(deviation from the brief's `room.mp4` — an iPhone-recorded HEVC 1080p30 clip, 98.035s,
110,784,616 bytes / ~106 MB, AAC audio). ffmpeg reads `.mov` natively; no conversion
needed. This video is the fixture intended for Task 11.

### Step 1 — Frame extraction

```
ffmpeg -i spike/room.mov -vf "fps=3" -q:v 2 spike/frames/frame_%04d.jpg
```

- Wall clock: **10 s**
- Output: **294 frames** (98.035 s × 3 fps ≈ 294 — matches expectation exactly)

### Step 2 — COLMAP (feature extraction → sequential matching → mapping)

```
colmap feature_extractor --database_path colmap.db --image_path frames \
  --ImageReader.camera_model OPENCV --ImageReader.single_camera 1
colmap sequential_matcher --database_path colmap.db
colmap mapper --database_path colmap.db --image_path frames --output_path sparse
```

- `feature_extractor` wall clock: **17 s** (internal timer reported 0.265 min); ran on
  CPU with no GPU/OpenGL error — **no `--SiftExtraction.use_gpu 0` workaround was
  needed** on this Mac/COLMAP build (contrary to the brief's anticipated risk).
- `sequential_matcher` wall clock: **17 s** (internal timer reported 0.282 min)
- `mapper` wall clock: **56 s** — dramatically faster than the 30–90 minute estimate
  in the task brief. With only 294 low-texture 1080p frames and CPU SIFT, COLMAP's
  incremental mapper converged quickly.

**Important finding — the reconstruction fragmented into 3 disconnected models**
instead of the single `sparse/0` the brief's Step 3 assumes. Registration counts
(verified two ways: `colmap model_analyzer` and `colmap model_converter ... TXT` +
counting non-comment lines in `images.txt`, both agree):

| Model                    | Registered images | / 294 total frames | points3D |
| ------------------------ | ----------------- | ------------------ | -------- |
| `sparse/0`               | 3                 | 1.0%               | 166      |
| `sparse/1`               | 155               | **52.7%**          | 12,730   |
| `sparse/2`               | 17                | 5.8%               | 1,770    |
| **Sum of all fragments** | 175               | **59.5%**          | —        |

The largest single connected model (`sparse/1`, 155/294 = 52.7%) is the only one
usable for Brush training (a splat model needs one consistent camera track, not three
disjoint ones). **Both the largest-single-model rate (52.7%) and the sum-of-fragments
rate (59.5%) are below the brief's 60% registration gate.** Likely causes: fast/jerky
handheld motion, motion blur, and/or texture-poor regions of the room breaking
sequential-matcher overlap between consecutive frames — this is a capture-technique
problem, not obviously a tooling misconfiguration. See the Findings/verdict section
below.

### Step 3 — Dataset layout + Brush training (flag/layout deviation)

The brief's `ln -s "$(pwd)/sparse" dataset/sparse` assumes a single model at
`sparse/0`. Because the mapper produced three fragments, this was adapted:

```
mkdir -p dataset/sparse
ln -s "$(pwd)/frames" dataset/images
ln -s "$(pwd)/sparse/1" dataset/sparse/0   # remap the largest model into the conventional slot
brush dataset --total-steps 18000 --export-path . --export-name splat.ply
```

All four Brush flags from Task 1 (`--total-steps`, `--export-path`, `--export-name`,
positional dataset path) worked exactly as documented — no corrections needed.

- Wall clock: **4192 s ≈ 69.9 min** (`brush_start.txt` → `brush_end.txt`,
  18000 steps against the 155-image `sparse/1` model)
- Brush wrote periodic checkpoints to the fixed `splat.ply` filename during training
  (sizes grew 14.9 MB → 54.7 MB → 110.2 MB as splat count increased over steps
  ~5000/10000/15000/18000, consistent with the default `--export-every 5000`)
- Final `spike/splat.ply`: **110,162,811 bytes (~105 MB)**
- Brush's own log (`brush_train.log`) produced no readable stdout when redirected to a
  file (its TUI/progress output apparently doesn't flush plain text to a non-tty);
  progress was tracked instead via periodic export-file size/mtime checks. Exit code: **0**.

### Step 4 — Quality inspection

Skipped per the controller's ruled deviation — visual verdict deferred to the user via
Brush's viewer / SuperSplat. Objective stats recorded instead (per the deviation):

- Registered vs. total frames: 155/294 (52.7%) on the trained model; 175/294 (59.5%)
  summed across all 3 fragments — **both below the 60% gate**
- `points3D` in the trained model (`sparse/1`): 12,730
- Reported splat count (from `splat-transform`, see Step 5): **467,000 gaussians**, 3 SH bands
- `spike/splat.ply` size: 110,162,811 bytes (~105 MB)

### Step 5 — Compression

```
npx --yes @playcanvas/splat-transform spike/splat.ply spike/splat.spz
```

- Wall clock: **~7 s** (splat-transform itself reported "done in 1.918s")
- `spike/splat.ply`: 110,162,811 bytes (~105 MB / 105M)
- `spike/splat.spz`: 11,459,738 bytes (~11 MB / 10.9M)
- Compression ratio: **~9.6×**

### Total wall-clock summary

| Step                         | Wall clock           |
| ---------------------------- | -------------------- |
| Frame extraction             | 10 s                 |
| COLMAP feature_extractor     | 17 s                 |
| COLMAP sequential_matcher    | 17 s                 |
| COLMAP mapper                | 56 s                 |
| Brush training (18000 steps) | 4192 s (~70 min)     |
| splat-transform compression  | 7 s                  |
| **Total**                    | **~4299 s ≈ 72 min** |

COLMAP's stages were far faster than the brief's 30–90 minute estimate for this frame
count/resolution on CPU; Brush training landed within the 30–60+ min estimate.

### Findings / verdict for the controller

- **Toolchain and flags are all verified correct** — no `--SiftExtraction.use_gpu 0`
  workaround was needed, and all Brush flags matched Task 1's notes exactly.
- **GATE CONCERN:** COLMAP registered only 52.7% of frames into the single connected
  model Brush actually trained on (59.5% if all 3 disconnected fragments are summed,
  which does not represent one usable trajectory). Both figures are under the brief's
  60% threshold. The reconstruction fragmenting into 3 separate models (rather than
  one continuous track covering most of the video) suggests the capture had motion
  blur, too-fast panning, or texture-poor stretches that broke sequential-frame
  matching — a capture-technique issue rather than a tool configuration bug.
- Despite the low registration rate, the rest of the chain (Brush training,
  `.ply` export, `.spz` compression) completed successfully end-to-end with no errors,
  producing a plausible-sized splat file (467K gaussians, ~105 MB ply / ~11 MB spz).
  Whether the visual quality is acceptable is for the user's GUI inspection
  (deferred per the ruled deviation) — but the registration-rate numbers alone are
  reason to flag this run **DONE_WITH_CONCERNS** rather than a clean pass, per the
  brief's GATE paragraph. Recommend the controller weigh re-capturing with slower,
  steadier sweeps and more deliberate overlap before treating this chain as validated
  for Milestone 1.

# 3DSpacesFromVids — Design Document

**Date:** 2026-08-21
**Status:** APPROVED — all sections reviewed during brainstorming

## Purpose & context

An open-source side/learning project: turn a phone video of an interior into a
photorealistic, walkable 3D scene in the browser. First goal is private use (scan own
home) and learning the 3D reconstruction domain end-to-end. Real estate agencies and
other use cases (insurance documentation, renovation planning, vacation rentals,
venues) are possible later directions, not POC requirements.

### Key decisions made during brainstorming

| Decision               | Choice                                          | Rationale                                                                                                 |
| ---------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Core technique         | 3D Gaussian Splatting (3DGS)                    | State of the art for photoreal walkable scenes from video; LiDAR not required                             |
| Capture (POC)          | Plain video, stock iPhone camera app            | Zero iOS dev; fastest path to end-to-end result                                                           |
| Capture (future)       | Custom ARKit capture app (iPhone 16 Pro, LiDAR) | Full control: poses + depth + RoomPlan at capture time                                                    |
| Compute (POC)          | Local Mac (M1 Pro, 32 GB) via Brush             | No extra cost; works on Apple Silicon                                                                     |
| Compute (future)       | Cloud GPU backend (e.g. RunPod RTX class)       | Same interface, minutes instead of an hour                                                                |
| Viewer                 | three.js web viewer                             | Shareable link, mobile-friendly, WebXR path to VR for free                                                |
| Pipeline language      | TypeScript                                      | User fluent in TS; orchestration is subprocess/API glue; heavy tools stay external CLIs behind interfaces |
| Architecture principle | Scene package as stable contract                | Pipeline and viewer evolve independently; every backend/capture/viewer is swappable                       |

## Section 1: Architecture overview

Monorepo with three parts:

```
capture (iPhone video, AirDrop for now)
   │
   ▼
pipeline (TypeScript CLI) ── stages: ingest → frames → poses → train → export
   │                              each stage = swappable backend behind an interface
   ▼
scene package (splat file + metadata.json)   ← the stable contract
   │
   ▼
viewer (three.js web app) — loads a scene package, first-person walkthrough
```

The **scene package is the contract**: the pipeline produces it, the viewer consumes
it, neither knows the other's internals. Backends (local Mac / cloud GPU), capture
sources (stock video / future ARKit app), and viewers (web / future WebXR / future
native) all swap independently.

Reuse note (native/VR futures): three.js code carries into native shells via WebView
and into VR via WebXR (Quest browser, Safari on visionOS 2+). A fully native
RealityKit/Metal viewer would be a rewrite of the rendering layer — but the scene
package (`.ply`/`.spz`; OpenUSD ratified splat support in 2026) is renderer-agnostic,
so assets always carry over.

## Section 2: Pipeline (TypeScript CLI)

Command shape: `spaces build ./video.mp4 --backend local`

| #   | Stage            | Tool / interface                                                                     | Output                                                                               |
| --- | ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| 1   | Ingest           | —                                                                                    | Job workspace `jobs/<name>/` + manifest tracking completed stages (resumable)        |
| 2   | Frame extraction | ffmpeg                                                                               | `frames/*.jpg`, ~2–4 fps, blur detection discards motion-blurred frames              |
| 3   | Pose estimation  | `PoseBackend` → COLMAP subprocess (first impl); future: ARKit poses from capture app | COLMAP-format camera poses                                                           |
| 4   | Training         | `TrainBackend` → Brush on Apple Silicon (first impl); future: cloud GPU (RunPod)     | `.ply` splat file                                                                    |
| 5   | Export           | ply → compressed web format (`.spz`, ~10x smaller)                                   | Scene package: `scene/{splats.spz, metadata.json}` (bounds, start position, up-axis) |

Notes:

- Blurry frames are the #1 quality killer → blur detection in stage 2.
- Stage 3 (COLMAP on CPU) is the slowest POC stage: tens of minutes per room.
- Stage 4 on M1 Pro: expect ~30–60+ min per room-scale scene; the swappable
  `TrainBackend` is what makes cloud GPU a drop-in later.
- Errors leave the workspace intact with a clear message; re-running skips
  completed stages.

## Section 3: Viewer (three.js web app)

Vite + TypeScript + three.js app that loads a scene package:

- **Splat rendering** — via an existing three.js splat library. Candidates: Spark,
  GaussianSplats3D (both load `.ply`/`.spz` and integrate as a three.js object).
  Decision rule: pick at the start of Milestone 2 by testing both against a real
  scene package from Milestone 1 — criteria are `.spz` support, mobile Safari
  performance, and maintenance activity. The library sits behind our own thin
  `SplatRenderer` wrapper so it stays swappable; writing our own rasterizer is a
  possible later deep-dive, not POC scope.
- **Navigation (built by us)** — two modes:
  - _Orbit mode_: spin/zoom around the scene (debugging, overview).
  - _Walk mode_: first-person WASD/arrows + mouse look on desktop, virtual
    joystick + drag on mobile. POC: fixed eye height above the floor plane, no
    collision detection (walking through walls allowed). Collision later, ideally
    from the LiDAR mesh once the capture app exists.
- **Loading UX** — progress bar (files are tens of MB even compressed); spawn at
  the `metadata.json` start position.
- **Deployment** — static site; hosting a tour = copying viewer + scene package to
  any static host (GitHub Pages, Netlify).

## Section 4: Roadmap

- **Milestone 0 — Tooling spike (~half a day):** install COLMAP + Brush + ffmpeg,
  run them by hand on a short one-room test video. No code. Validates the
  toolchain on Apple Silicon before building anything around it.
- **Milestone 1 — Pipeline MVP:** TypeScript CLI wrapping the tools; video in →
  scene package out.
- **Milestone 2 — Viewer MVP:** load scene package, orbit + walk modes.
  **POC finish line: walking through your own room in a browser.**
- **Milestone 3 — Quality & shareability:** better frame selection, capture
  technique guide (filming technique is half the quality battle), one-command
  static export of a shareable tour.

Later stages (each gets its own design cycle):

- **Custom ARKit capture app** (Swift) — poses + LiDAR depth at capture; removes
  the slow COLMAP stage; enables collision walls and RoomPlan floor plans.
- **Cloud GPU `TrainBackend`** — same interface, ~10x faster training.
- **WebXR walk mode** — mostly free thanks to three.js.
- **Furniture removal** — research-grade in 3D; realistically starts as 2D virtual
  staging on rendered views, not true 3D defurnishing.

## Section 5: Error handling & testing

- External tools fail opaquely → each stage validates its **output** (did COLMAP
  register enough frames? does the `.ply` parse?) and reports failures in plain
  language with the tool's log attached.
- Unit tests for our own logic (manifest/resume, blur scoring, metadata
  generation) with mocked subprocesses.
- One small real fixture video for end-to-end integration testing.
- Viewer: manual testing — automated visual testing of a splat renderer is not a
  POC-sized problem.

# 3DSpacesFromVids — Design Document

**Date:** 2026-08-21
**Status:** IN PROGRESS — sections 1–2 approved, remaining sections under discussion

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

## Section 1: Architecture overview ✅ approved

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

## Section 2: Pipeline (TypeScript CLI) ✅ approved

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

## Section 3: Viewer — TO BE DESIGNED

(three.js web app, first-person navigation; details pending discussion)

## Section 4: Roadmap / later stages — TO BE DESIGNED

Candidates discussed: custom ARKit capture app, cloud GPU backend, WebXR mode,
furniture removal ("defurnishing" — hard, active research; 2D staging commercial today).

## Section 5: Testing & error handling — TO BE DESIGNED

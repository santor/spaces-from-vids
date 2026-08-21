# CLAUDE.md — 3DSpacesFromVids

## What this project is

Open-source side/learning project: turn a phone video of an interior (iPhone 16 Pro)
into a photorealistic, walkable 3D scene in the browser using 3D Gaussian Splatting.
Owner: Sandor (fluent in TypeScript; Java and some C/C++; **no Python** — keep
everything TypeScript, heavy tools run as external CLIs).

## Read these before doing anything substantial

1. `docs/superpowers/specs/2026-08-21-3d-spaces-from-vids-design.md` — the approved design (architecture, decisions, roadmap)
2. `docs/superpowers/plans/2026-08-21-poc-milestones-0-2.md` — the implementation plan (checkbox tasks; execute in order, tick as you go)
3. `docs/spike-notes.md` — verified tool versions and **the exact Brush CLI flags** (exists once Milestone 0 ran)
4. `references.md` — research links

## Architecture in one line

`video → pipeline (TS CLI: ingest → frames → poses → train → export) → scene package → viewer (three.js)`

Non-negotiable principles from the spec:

- **The scene package (`scene/{splats.spz, metadata.json}`) is the only contract**
  between pipeline and viewer. Never couple them any other way; the viewer's
  `SceneMetadata` type is deliberately a mirror, not shared code.
- **Everything heavy is swappable**: `PoseBackend` (COLMAP now, ARKit later),
  `TrainBackend` (Brush locally now, cloud GPU later), `SplatRenderer` (Spark or
  GaussianSplats3D behind a wrapper). New capability = new implementation of an
  existing interface, not a rewrite.
- **Stages are resumable**: the job manifest (`jobs/<name>/manifest.json`) tracks
  stage status; re-runs skip completed stages. Failures must leave the workspace
  intact and produce plain-language errors pointing at the tool log in `jobs/<name>/logs/`.

## Repo layout

- `packages/pipeline` — `@spaces/pipeline`, the `spaces` CLI (build, publish)
- `packages/viewer` — `@spaces/viewer`, Vite + three.js walkthrough viewer
- `jobs/` — job workspaces (gitignored)
- `spike/` — throwaway spike material (gitignored)

## Commands

```bash
npm test                                                  # all workspace tests (vitest)
npm run dev -w @spaces/pipeline -- build <video> --name <job>
npm run dev -w @spaces/pipeline -- publish --name <job>
npm run dev -w @spaces/viewer                             # then open /?scene=<job>
```

External tools required on PATH: `ffmpeg`, `colmap`, `brush` (see spike notes for versions).

## Working conventions

- TDD for our own logic (superpowers:test-driven-development). External tools are
  **never** invoked in unit tests — mock via the `run` DI parameter every stage/backend accepts.
- Viewer is verified manually against the checklists in the plan tasks.
- Machine context: macOS Apple Silicon (M1 Pro, 32 GB). Training a room takes tens
  of minutes — never run `spaces build` casually inside a task; ask first.
- Commit frequently, one logical change per commit.

# 3DSpacesFromVids POC (Milestones 0–2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Video of a room in → walkable photorealistic 3D scene in the browser, via a TypeScript pipeline wrapping ffmpeg/COLMAP/Brush and a three.js viewer.

**Architecture:** npm-workspaces monorepo with `packages/pipeline` (CLI: ingest → frames → poses → train → export, each stage behind a swappable interface, resumable via a job manifest) and `packages/viewer` (Vite + three.js, loads the "scene package" contract: `splats.spz` + `metadata.json`). External tools run as subprocesses; no Python.

**Tech Stack:** TypeScript, Node 20+, commander, sharp, vitest, three.js, @sparkjsdev/spark (pending Task 12 eval), @playcanvas/splat-transform, ffmpeg, COLMAP, Brush.

**Spec:** `docs/superpowers/specs/2026-08-21-3d-spaces-from-vids-design.md`

## Global Constraints

- Pipeline language is TypeScript; heavy tools are external CLIs behind `PoseBackend` / `TrainBackend` interfaces (spec §2).
- The scene package `scene/{splats.spz, metadata.json}` is the only contract between pipeline and viewer (spec §1).
- Every stage must be resumable: re-running skips stages marked done in the job manifest (spec §2).
- Stage failures must leave the workspace intact and report plain-language errors with the tool log attached (spec §5).
- Unit tests (vitest) for our own logic with mocked subprocesses; external tools are not invoked in unit tests (spec §5).
- Viewer is manually tested against the checklists in tasks 13–18 (spec §5).
- Target machine: macOS Apple Silicon (M1 Pro, 32 GB). All commands must work there.

---

## Milestone 0 — Tooling spike

### Task 1: Install and verify the external toolchain

Manual/spike task — no application code, no TDD. Its deliverable is a committed notes file proving the toolchain runs on this Mac.

**Files:**

- Create: `docs/spike-notes.md`

**Interfaces:**

- Consumes: nothing
- Produces: verified install of `ffmpeg`, `colmap`, `brush` binaries on PATH; `docs/spike-notes.md` recording exact versions and the exact Brush CLI flags (later tasks reference these)

- [ ] **Step 1: Install ffmpeg and COLMAP via Homebrew**

```bash
brew install ffmpeg colmap
ffmpeg -version | head -1
colmap -h | head -5
```

Expected: both print version/help text.

- [ ] **Step 2: Install Brush**

Download the latest macOS release from https://github.com/ArthurBrussee/brush/releases (or `cargo install --git https://github.com/ArthurBrussee/brush.git brush-app` if a Rust toolchain is present). Place the binary on PATH as `brush`.

```bash
brush --help
```

Expected: help text listing CLI options. **Record the exact option names for: dataset path argument, total training steps, export path, export filename** in `docs/spike-notes.md` — Task 8 consumes these as `BRUSH_ARGS`.

- [ ] **Step 3: Write docs/spike-notes.md skeleton**

```markdown
# Tooling spike notes (Milestone 0)

## Versions

- ffmpeg: <output of ffmpeg -version, first line>
- colmap: <version>
- brush: <version / release tag>

## Brush CLI flags (verified via brush --help)

- dataset path: <positional or flag>
- training steps flag: <e.g. --total-steps>
- export path flag: <e.g. --export-path>
- export name flag: <e.g. --export-name>

## Manual pipeline run (Task 2)

(timings and findings go here)
```

- [ ] **Step 4: Commit**

```bash
git add docs/spike-notes.md
git commit -m "spike: verify ffmpeg/colmap/brush toolchain on Apple Silicon"
```

### Task 2: Manual end-to-end reconstruction of one room

Manual/spike task. Proves the whole chain before any code is written. Film ~60–90s of one room on the iPhone 16 Pro first: slow, steady, good light, overlapping sweeps, avoid fast rotation.

**Files:**

- Modify: `docs/spike-notes.md`
- Create: `spike/` working directory (gitignored — add `spike/` to `.gitignore`)

**Interfaces:**

- Consumes: toolchain from Task 1; a real room video `spike/room.mp4` (AirDropped from iPhone)
- Produces: `spike/splat.ply` viewable in Brush's viewer / SuperSplat; timing numbers and quality verdict in `docs/spike-notes.md`; the video becomes the fixture for Task 11

- [ ] **Step 1: Extract frames**

```bash
mkdir -p spike/frames
ffmpeg -i spike/room.mp4 -vf "fps=3" -q:v 2 spike/frames/frame_%04d.jpg
ls spike/frames | wc -l
```

Expected: roughly 3 × video-seconds JPEGs (180–270 for a 60–90s video).

- [ ] **Step 2: Run COLMAP (feature extraction → sequential matching → mapping)**

```bash
cd spike
colmap feature_extractor --database_path colmap.db --image_path frames \
  --ImageReader.camera_model OPENCV --ImageReader.single_camera 1
colmap sequential_matcher --database_path colmap.db
mkdir -p sparse
colmap mapper --database_path colmap.db --image_path frames --output_path sparse
ls sparse/0
```

Expected: `sparse/0/` contains `cameras.bin`, `images.bin`, `points3D.bin`. Note wall-clock time in spike-notes. (Sequential matcher is the right choice for video frames — consecutive frames overlap.)

- [ ] **Step 3: Arrange the dataset the way Brush expects and train**

Brush consumes a COLMAP-layout dataset directory (images + sparse model):

```bash
cd spike
mkdir -p dataset
ln -s "$(pwd)/frames" dataset/images
ln -s "$(pwd)/sparse" dataset/sparse
brush dataset --total-steps 18000 --export-path . --export-name splat.ply
```

(Substitute the exact flag names recorded in Task 1 if they differ; update spike-notes if so.) Expected: training runs on the M1 Pro GPU and writes `spike/splat.ply`. Record wall-clock time.

- [ ] **Step 4: Inspect the result**

Open `spike/splat.ply` in Brush's viewer (`brush spike/splat.ply --with-viewer` or drag into the app) and/or https://superspl.at/editor. Verdict question for spike-notes: _would you accept this quality for a home walkthrough?_ Note artifacts (floaters, blurry regions, holes).

- [ ] **Step 5: Test the compression step works too**

```bash
npx @playcanvas/splat-transform spike/splat.ply spike/splat.spz
ls -lh spike/splat.ply spike/splat.spz
```

Expected: `.spz` is several times smaller. Record both sizes.

- [ ] **Step 6: Record findings and commit**

Fill the "Manual pipeline run" section of `docs/spike-notes.md`: timings per step, file sizes, quality verdict, any flag corrections. Add `spike/` to `.gitignore`.

```bash
git add docs/spike-notes.md .gitignore
git commit -m "spike: manual video->splat pipeline verified on one room"
```

**GATE:** If COLMAP registers <60% of frames or Brush fails/produces garbage, stop and re-plan (different capture technique, more frames, or cloud training earlier than planned) before building Milestone 1 around a broken chain.

---

## Milestone 1 — Pipeline MVP

### Task 3: Monorepo scaffold

**Files:**

- Create: `package.json` (workspace root), `tsconfig.base.json`, `packages/pipeline/package.json`, `packages/pipeline/tsconfig.json`, `packages/pipeline/vitest.config.ts`, `packages/pipeline/src/index.ts`, `packages/pipeline/test/smoke.test.ts`

**Interfaces:**

- Consumes: nothing
- Produces: `npm test -w @spaces/pipeline` runs vitest; TS strict mode compiles; later tasks add files under `packages/pipeline/src/`

- [ ] **Step 1: Root package.json and base tsconfig**

`package.json`:

```json
{
  "name": "3dspacesfromvids",
  "private": true,
  "workspaces": ["packages/*"],
  "scripts": { "test": "npm run test --workspaces --if-present" }
}
```

`tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- [ ] **Step 2: Pipeline package**

`packages/pipeline/package.json`:

```json
{
  "name": "@spaces/pipeline",
  "version": "0.0.1",
  "type": "module",
  "bin": { "spaces": "./dist/cli.js" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "dev": "tsx src/cli.ts"
  },
  "dependencies": {
    "commander": "^12.0.0",
    "sharp": "^0.33.0"
  },
  "devDependencies": {
    "tsx": "^4.7.0",
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

`packages/pipeline/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "outDir": "dist", "rootDir": "src" },
  "include": ["src"]
}
```

`packages/pipeline/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
```

`packages/pipeline/src/index.ts`:

```ts
export const VERSION = "0.0.1";
```

- [ ] **Step 3: Smoke test**

`packages/pipeline/test/smoke.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { VERSION } from "../src/index.js";

describe("smoke", () => {
  it("package wires up", () => {
    expect(VERSION).toBe("0.0.1");
  });
});
```

- [ ] **Step 4: Install and run**

```bash
npm install
npm test -w @spaces/pipeline
```

Expected: 1 test passes.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: monorepo scaffold with pipeline package and vitest"
```

### Task 4: Job workspace and manifest (ingest stage)

**Files:**

- Create: `packages/pipeline/src/job.ts`, `packages/pipeline/test/job.test.ts`

**Interfaces:**

- Consumes: nothing
- Produces:

  ```ts
  type StageName = "frames" | "poses" | "train" | "export";
  type StageStatus = { status: "pending" | "done" | "failed"; completedAt?: string; error?: string };
  interface Manifest { name: string; video: string; createdAt: string; stages: Record<StageName, StageStatus>; }
  interface JobPaths { root: string; videoPath: string; framesDir: string; colmapDir: string; datasetDir: string; splatsDir: string; sceneDir: string; logsDir: string; manifestPath: string; }
  createJob(jobsRoot: string, name: string, videoPath: string): Promise<JobPaths>   // copies video in, writes fresh manifest; if job exists, returns existing paths without touching manifest (resume)
  jobPaths(jobsRoot: string, name: string): JobPaths
  loadManifest(paths: JobPaths): Promise<Manifest>
  saveManifest(paths: JobPaths, m: Manifest): Promise<void>
  markStage(paths: JobPaths, stage: StageName, status: StageStatus): Promise<void>  // load-modify-save
  isStageDone(m: Manifest, stage: StageName): boolean
  ```

- [ ] **Step 1: Write failing tests**

`packages/pipeline/test/job.test.ts`:

```ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createJob, isStageDone, loadManifest, markStage } from "../src/job.js";

async function makeVideo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "vid-"));
  const p = join(dir, "room.mp4");
  await writeFile(p, "fake video bytes");
  return p;
}

describe("job workspace", () => {
  it("createJob lays out directories and a pending manifest", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const paths = await createJob(jobsRoot, "kitchen", await makeVideo());
    expect(existsSync(paths.framesDir)).toBe(true);
    expect(existsSync(paths.videoPath)).toBe(true);
    const m = await loadManifest(paths);
    expect(m.name).toBe("kitchen");
    expect(m.stages.frames.status).toBe("pending");
    expect(isStageDone(m, "frames")).toBe(false);
  });

  it("markStage persists status", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const paths = await createJob(jobsRoot, "kitchen", await makeVideo());
    await markStage(paths, "frames", {
      status: "done",
      completedAt: new Date().toISOString(),
    });
    const m = await loadManifest(paths);
    expect(isStageDone(m, "frames")).toBe(true);
    expect(m.stages.poses.status).toBe("pending");
  });

  it("createJob on existing job keeps the manifest (resume)", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const video = await makeVideo();
    const paths = await createJob(jobsRoot, "kitchen", video);
    await markStage(paths, "frames", { status: "done" });
    const again = await createJob(jobsRoot, "kitchen", video);
    const m = await loadManifest(again);
    expect(isStageDone(m, "frames")).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/job.js`.

- [ ] **Step 3: Implement `src/job.ts`**

```ts
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type StageName = "frames" | "poses" | "train" | "export";
export interface StageStatus {
  status: "pending" | "done" | "failed";
  completedAt?: string;
  error?: string;
}
export interface Manifest {
  name: string;
  video: string;
  createdAt: string;
  stages: Record<StageName, StageStatus>;
}
export interface JobPaths {
  root: string;
  videoPath: string;
  framesDir: string;
  colmapDir: string;
  datasetDir: string;
  splatsDir: string;
  sceneDir: string;
  logsDir: string;
  manifestPath: string;
}

const STAGES: StageName[] = ["frames", "poses", "train", "export"];

export function jobPaths(jobsRoot: string, name: string): JobPaths {
  const root = join(jobsRoot, name);
  return {
    root,
    videoPath: join(root, "input.mp4"),
    framesDir: join(root, "frames"),
    colmapDir: join(root, "colmap"),
    datasetDir: join(root, "dataset"),
    splatsDir: join(root, "splats"),
    sceneDir: join(root, "scene"),
    logsDir: join(root, "logs"),
    manifestPath: join(root, "manifest.json"),
  };
}

export async function createJob(
  jobsRoot: string,
  name: string,
  videoPath: string,
): Promise<JobPaths> {
  const paths = jobPaths(jobsRoot, name);
  for (const dir of [
    paths.root,
    paths.framesDir,
    paths.colmapDir,
    paths.datasetDir,
    paths.splatsDir,
    paths.sceneDir,
    paths.logsDir,
  ]) {
    await mkdir(dir, { recursive: true });
  }
  if (!existsSync(paths.manifestPath)) {
    await copyFile(videoPath, paths.videoPath);
    const manifest: Manifest = {
      name,
      video: videoPath,
      createdAt: new Date().toISOString(),
      stages: Object.fromEntries(
        STAGES.map((s) => [s, { status: "pending" }]),
      ) as Manifest["stages"],
    };
    await saveManifest(paths, manifest);
  }
  return paths;
}

export async function loadManifest(paths: JobPaths): Promise<Manifest> {
  return JSON.parse(await readFile(paths.manifestPath, "utf8")) as Manifest;
}

export async function saveManifest(
  paths: JobPaths,
  m: Manifest,
): Promise<void> {
  await writeFile(paths.manifestPath, JSON.stringify(m, null, 2));
}

export async function markStage(
  paths: JobPaths,
  stage: StageName,
  status: StageStatus,
): Promise<void> {
  const m = await loadManifest(paths);
  m.stages[stage] = status;
  await saveManifest(paths, m);
}

export function isStageDone(m: Manifest, stage: StageName): boolean {
  return m.stages[stage].status === "done";
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS (3 tests + smoke).

- [ ] **Step 5: Commit**

```bash
git add packages/pipeline/src/job.ts packages/pipeline/test/job.test.ts
git commit -m "feat: job workspace with resumable stage manifest"
```

### Task 5: Subprocess runner with logging

**Files:**

- Create: `packages/pipeline/src/run-tool.ts`, `packages/pipeline/test/run-tool.test.ts`

**Interfaces:**

- Consumes: nothing
- Produces:

  ```ts
  class ToolError extends Error { logPath: string; }
  runTool(cmd: string, args: string[], opts: { cwd?: string; logPath: string }): Promise<void>
  // spawns cmd, streams stdout+stderr to logPath; on non-zero exit throws
  // ToolError whose message includes cmd name and the last 20 log lines (spec §5)
  ```

- [ ] **Step 1: Write failing tests** (uses `node -e` as the subprocess — no external tools)

`packages/pipeline/test/run-tool.test.ts`:

```ts
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ToolError, runTool } from "../src/run-tool.js";

describe("runTool", () => {
  it("captures stdout to the log file on success", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    const logPath = join(dir, "ok.log");
    await runTool("node", ["-e", "console.log('hello tool')"], { logPath });
    expect(await readFile(logPath, "utf8")).toContain("hello tool");
  });

  it("throws ToolError with log tail on failure", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    const logPath = join(dir, "fail.log");
    await expect(
      runTool("node", ["-e", "console.error('boom reason'); process.exit(3)"], {
        logPath,
      }),
    ).rejects.toSatisfy((e: unknown) => {
      const err = e as ToolError;
      return (
        err instanceof ToolError &&
        err.message.includes("boom reason") &&
        err.logPath === logPath
      );
    });
  });

  it("throws ToolError when the binary does not exist", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    await expect(
      runTool("definitely-not-a-real-binary-xyz", [], {
        logPath: join(dir, "x.log"),
      }),
    ).rejects.toBeInstanceOf(ToolError);
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/run-tool.js`.

- [ ] **Step 3: Implement `src/run-tool.ts`**

```ts
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";

export class ToolError extends Error {
  constructor(
    message: string,
    public readonly logPath: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

export async function runTool(
  cmd: string,
  args: string[],
  opts: { cwd?: string; logPath: string },
): Promise<void> {
  const log = createWriteStream(opts.logPath, { flags: "a" });
  log.write(`$ ${cmd} ${args.join(" ")}\n`);
  const code = await new Promise<number>((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on("error", reject);
    child.on("close", (c) => resolve(c ?? -1));
  }).catch(async (err: Error) => {
    log.end();
    throw new ToolError(
      `${cmd} could not be started: ${err.message}`,
      opts.logPath,
    );
  });
  await new Promise((r) => log.end(r));
  if (code !== 0) {
    const tail = (await readFile(opts.logPath, "utf8"))
      .split("\n")
      .slice(-20)
      .join("\n");
    throw new ToolError(
      `${cmd} failed with exit code ${code}. Last log lines (full log: ${opts.logPath}):\n${tail}`,
      opts.logPath,
    );
  }
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/pipeline/src/run-tool.ts packages/pipeline/test/run-tool.test.ts
git commit -m "feat: subprocess runner with log capture and plain-language failures"
```

### Task 6: Frame extraction stage with blur filtering

**Files:**

- Create: `packages/pipeline/src/stages/frames.ts`, `packages/pipeline/src/blur.ts`, `packages/pipeline/test/blur.test.ts`, `packages/pipeline/test/frames.test.ts`

**Interfaces:**

- Consumes: `runTool` (Task 5), `JobPaths` (Task 4)
- Produces:

  ```ts
  blurScore(imagePath: string): Promise<number>          // variance of Laplacian, higher = sharper
  extractFrames(job: JobPaths, opts?: { fps?: number; blurKeepRatio?: number }, run?: typeof runTool): Promise<{ kept: number; dropped: number }>
  // default fps 3; scores all frames, drops the blurriest (1 - blurKeepRatio) fraction, default keeps 85%
  ```

  Output frames land in `job.framesDir` as `frame_0001.jpg`… The optional `run` parameter is the DI seam unit tests use to mock ffmpeg — the same pattern Tasks 7 and 8 use.

- [ ] **Step 1: Write failing blur tests** (generate synthetic sharp/blurry images with sharp — no fixtures needed)

`packages/pipeline/test/blur.test.ts`:

```ts
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { blurScore } from "../src/blur.js";

async function checkerboard(path: string, blurSigma?: number): Promise<string> {
  // 8px checkerboard = lots of edges = sharp; gaussian blur destroys them
  const tile = Buffer.from(
    `<svg width="256" height="256"><defs><pattern id="p" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="black"/><rect x="8" y="8" width="8" height="8" fill="black"/><rect x="8" width="8" height="8" fill="white"/><rect y="8" width="8" height="8" fill="white"/></pattern></defs><rect width="256" height="256" fill="url(#p)"/></svg>`,
  );
  let img = sharp(tile);
  if (blurSigma) img = img.blur(blurSigma);
  await img.jpeg().toFile(path);
  return path;
}

describe("blurScore", () => {
  it("scores a sharp image higher than its blurred copy", async () => {
    const dir = await mkdtemp(join(tmpdir(), "blur-"));
    const sharpScore = await blurScore(
      await checkerboard(join(dir, "sharp.jpg")),
    );
    const blurryScore = await blurScore(
      await checkerboard(join(dir, "blurry.jpg"), 6),
    );
    expect(sharpScore).toBeGreaterThan(blurryScore * 2);
  });
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/blur.js`.

- [ ] **Step 3: Implement `src/blur.ts`**

```ts
import sharp from "sharp";

/** Variance of the Laplacian on a downscaled greyscale image. Higher = sharper. */
export async function blurScore(imagePath: string): Promise<number> {
  const { data, info } = await sharp(imagePath)
    .resize({ width: 512, withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap =
        4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Write failing frames-stage test** (ffmpeg mocked via the `run` DI seam; the mock writes fake frames)

`packages/pipeline/test/frames.test.ts`:

```ts
import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createJob } from "../src/job.js";
import { extractFrames } from "../src/stages/frames.js";

describe("extractFrames", () => {
  it("invokes ffmpeg then drops the blurriest frames", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
    const video = join(videoDir, "room.mp4");
    await writeFile(video, "fake");
    const job = await createJob(jobsRoot, "kitchen", video);

    const fakeFfmpeg = async (cmd: string, args: string[]): Promise<void> => {
      expect(cmd).toBe("ffmpeg");
      expect(args.join(" ")).toContain("fps=3");
      // 4 sharp frames, 1 very blurry one
      const svg = Buffer.from(
        `<svg width="64" height="64"><rect width="32" height="64" fill="black"/><rect x="32" width="32" height="64" fill="white"/></svg>`,
      );
      for (let i = 1; i <= 4; i++) {
        await sharp(svg)
          .jpeg()
          .toFile(join(job.framesDir, `frame_000${i}.jpg`));
      }
      await sharp(svg)
        .blur(20)
        .jpeg()
        .toFile(join(job.framesDir, "frame_0005.jpg"));
    };

    const result = await extractFrames(
      job,
      { fps: 3, blurKeepRatio: 0.8 },
      fakeFfmpeg,
    );
    expect(result.kept).toBe(4);
    expect(result.dropped).toBe(1);
    const remaining = await readdir(job.framesDir);
    expect(remaining).toHaveLength(4);
    expect(remaining).not.toContain("frame_0005.jpg");
  });
});
```

- [ ] **Step 6: Run test, verify it fails**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/stages/frames.js`.

- [ ] **Step 7: Implement `src/stages/frames.ts`**

```ts
import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { blurScore } from "../blur.js";
import type { JobPaths } from "../job.js";
import { runTool } from "../run-tool.js";

export interface FrameExtractionResult {
  kept: number;
  dropped: number;
}

export async function extractFrames(
  job: JobPaths,
  opts: { fps?: number; blurKeepRatio?: number } = {},
  run: typeof runTool = runTool,
): Promise<FrameExtractionResult> {
  const fps = opts.fps ?? 3;
  const keepRatio = opts.blurKeepRatio ?? 0.85;

  await run(
    "ffmpeg",
    [
      "-y",
      "-i",
      job.videoPath,
      "-vf",
      `fps=${fps}`,
      "-q:v",
      "2",
      join(job.framesDir, "frame_%04d.jpg"),
    ],
    { logPath: join(job.logsDir, "ffmpeg.log") },
  );

  const frames = (await readdir(job.framesDir))
    .filter((f) => f.endsWith(".jpg"))
    .sort();
  if (frames.length === 0) {
    throw new Error(
      `ffmpeg produced no frames — is ${job.videoPath} a valid video? See ${join(job.logsDir, "ffmpeg.log")}`,
    );
  }

  const scored = await Promise.all(
    frames.map(async (f) => ({
      file: f,
      score: await blurScore(join(job.framesDir, f)),
    })),
  );
  scored.sort((a, b) => b.score - a.score);
  const keepCount = Math.max(1, Math.round(scored.length * keepRatio));
  const toDrop = scored.slice(keepCount);
  for (const { file } of toDrop) {
    await unlink(join(job.framesDir, file));
  }
  return { kept: keepCount, dropped: toDrop.length };
}
```

- [ ] **Step 8: Run all tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add packages/pipeline/src/blur.ts packages/pipeline/src/stages/frames.ts packages/pipeline/test/blur.test.ts packages/pipeline/test/frames.test.ts
git commit -m "feat: frame extraction stage with Laplacian blur filtering"
```

### Task 7: PoseBackend interface + COLMAP implementation

**Files:**

- Create: `packages/pipeline/src/backends/pose.ts`, `packages/pipeline/src/backends/colmap.ts`, `packages/pipeline/test/colmap.test.ts`

**Interfaces:**

- Consumes: `runTool` (Task 5), `JobPaths` (Task 4)
- Produces:

  ```ts
  interface PoseResult { modelDir: string; registeredImages: number; totalImages: number; }
  interface PoseBackend { readonly name: string; estimatePoses(job: JobPaths): Promise<PoseResult>; }
  class ColmapPoseBackend implements PoseBackend   // constructor(run: typeof runTool = runTool)
  ```

  `modelDir` is `<colmapDir>/sparse/0`. Validation rule (spec §5): fewer than 60% registered frames → throw with a plain-language message suggesting slower filming / more overlap.

- [ ] **Step 1: Write failing tests** (COLMAP mocked; the mock fabricates `images.txt` — the registered-image count is parsed from the TXT model, 2 non-comment lines per image)

`packages/pipeline/test/colmap.test.ts`:

```ts
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ColmapPoseBackend } from "../src/backends/colmap.js";
import { createJob } from "../src/job.js";
import type { JobPaths } from "../src/job.js";

async function makeJob(frameCount: number): Promise<JobPaths> {
  const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
  const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
  const video = join(videoDir, "room.mp4");
  await writeFile(video, "fake");
  const job = await createJob(jobsRoot, "kitchen", video);
  for (let i = 0; i < frameCount; i++) {
    await writeFile(
      join(job.framesDir, `frame_${String(i).padStart(4, "0")}.jpg`),
      "img",
    );
  }
  return job;
}

function fakeColmap(registeredImages: number) {
  const calls: string[][] = [];
  const run = async (cmd: string, args: string[]): Promise<void> => {
    calls.push([cmd, ...args]);
    if (args[0] === "mapper") {
      const outIdx = args.indexOf("--output_path");
      const modelDir = join(args[outIdx + 1], "0");
      await mkdir(modelDir, { recursive: true });
      await writeFile(join(modelDir, "cameras.bin"), "bin");
    }
    if (args[0] === "model_converter") {
      const outIdx = args.indexOf("--output_path");
      const lines = ["# comment header"];
      for (let i = 0; i < registeredImages; i++) {
        lines.push(
          `${i + 1} 0.9 0.1 0.1 0.1 1 2 3 1 frame_${i}.jpg`,
          "0.5 0.5 -1",
        );
      }
      await writeFile(join(args[outIdx + 1], "images.txt"), lines.join("\n"));
    }
  };
  return { run, calls };
}

describe("ColmapPoseBackend", () => {
  it("runs feature_extractor, sequential_matcher, mapper, model_converter and reports counts", async () => {
    const job = await makeJob(10);
    const { run, calls } = fakeColmap(9);
    const result = await new ColmapPoseBackend(run).estimatePoses(job);
    expect(calls.map((c) => c[1])).toEqual([
      "feature_extractor",
      "sequential_matcher",
      "mapper",
      "model_converter",
    ]);
    expect(result.registeredImages).toBe(9);
    expect(result.totalImages).toBe(10);
    expect(result.modelDir).toContain(join("sparse", "0"));
  });

  it("fails plainly when registration rate is below 60%", async () => {
    const job = await makeJob(10);
    const { run } = fakeColmap(4);
    await expect(new ColmapPoseBackend(run).estimatePoses(job)).rejects.toThrow(
      /registered only 4 of 10/i,
    );
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/backends/colmap.js`.

- [ ] **Step 3: Implement `src/backends/pose.ts` and `src/backends/colmap.ts`**

`src/backends/pose.ts`:

```ts
import type { JobPaths } from "../job.js";

export interface PoseResult {
  modelDir: string;
  registeredImages: number;
  totalImages: number;
}

export interface PoseBackend {
  readonly name: string;
  estimatePoses(job: JobPaths): Promise<PoseResult>;
}
```

`src/backends/colmap.ts`:

```ts
import { mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { JobPaths } from "../job.js";
import { runTool } from "../run-tool.js";
import type { PoseBackend, PoseResult } from "./pose.js";

export class ColmapPoseBackend implements PoseBackend {
  readonly name = "colmap";
  constructor(private readonly run: typeof runTool = runTool) {}

  async estimatePoses(job: JobPaths): Promise<PoseResult> {
    const db = join(job.colmapDir, "colmap.db");
    const sparse = join(job.colmapDir, "sparse");
    const logPath = join(job.logsDir, "colmap.log");
    await mkdir(sparse, { recursive: true });

    await this.run(
      "colmap",
      [
        "feature_extractor",
        "--database_path",
        db,
        "--image_path",
        job.framesDir,
        "--ImageReader.camera_model",
        "OPENCV",
        "--ImageReader.single_camera",
        "1",
      ],
      { logPath },
    );
    await this.run("colmap", ["sequential_matcher", "--database_path", db], {
      logPath,
    });
    await this.run(
      "colmap",
      [
        "mapper",
        "--database_path",
        db,
        "--image_path",
        job.framesDir,
        "--output_path",
        sparse,
      ],
      { logPath },
    );

    const modelDir = join(sparse, "0");
    if (!existsSync(modelDir)) {
      throw new Error(
        `COLMAP could not build a 3D model from these frames (no ${modelDir}). ` +
          `This usually means too little overlap between frames — film slower with more overlap. Log: ${logPath}`,
      );
    }

    await this.run(
      "colmap",
      [
        "model_converter",
        "--input_path",
        modelDir,
        "--output_path",
        modelDir,
        "--output_type",
        "TXT",
      ],
      { logPath },
    );

    const imagesTxt = await readFile(join(modelDir, "images.txt"), "utf8");
    const dataLines = imagesTxt
      .split("\n")
      .filter((l) => l.trim() !== "" && !l.startsWith("#"));
    const registeredImages = Math.floor(dataLines.length / 2);
    const totalImages = (await readdir(job.framesDir)).filter((f) =>
      f.endsWith(".jpg"),
    ).length;

    if (registeredImages / totalImages < 0.6) {
      throw new Error(
        `COLMAP registered only ${registeredImages} of ${totalImages} frames (<60%). ` +
          `The reconstruction would be unreliable — refilm with slower movement and more overlap. Log: ${logPath}`,
      );
    }
    return { modelDir, registeredImages, totalImages };
  }
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/pipeline/src/backends/
git add packages/pipeline/test/colmap.test.ts
git commit -m "feat: PoseBackend interface with COLMAP implementation"
```

### Task 8: TrainBackend interface + Brush implementation

**Files:**

- Create: `packages/pipeline/src/backends/train.ts`, `packages/pipeline/src/backends/brush.ts`, `packages/pipeline/test/brush.test.ts`

**Interfaces:**

- Consumes: `runTool` (Task 5), `JobPaths` (Task 4), `PoseResult` (Task 7); Brush flag names verified in Task 1 spike notes
- Produces:

  ```ts
  interface TrainResult { plyPath: string; }
  interface TrainBackend { readonly name: string; train(job: JobPaths, poses: PoseResult): Promise<TrainResult>; }
  class BrushTrainBackend implements TrainBackend  // constructor(opts?: { totalSteps?: number }, run: typeof runTool = runTool)
  ```

  The backend symlinks `dataset/images -> framesDir` and `dataset/sparse -> colmap/sparse`, runs Brush on `datasetDir`, and validates the exported `.ply` exists and is >1 MB. **If the spike recorded different flag names, adjust the `args` array in `brush.ts` — it is built in one place.**

- [ ] **Step 1: Write failing tests**

`packages/pipeline/test/brush.test.ts`:

```ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BrushTrainBackend } from "../src/backends/brush.js";
import { createJob } from "../src/job.js";
import type { PoseResult } from "../src/backends/pose.js";

async function makeJobWithPoses() {
  const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
  const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
  const video = join(videoDir, "room.mp4");
  await writeFile(video, "fake");
  const job = await createJob(jobsRoot, "kitchen", video);
  const poses: PoseResult = {
    modelDir: join(job.colmapDir, "sparse", "0"),
    registeredImages: 9,
    totalImages: 10,
  };
  return { job, poses };
}

describe("BrushTrainBackend", () => {
  it("runs brush on the dataset dir and returns the exported ply", async () => {
    const { job, poses } = await makeJobWithPoses();
    const run = async (cmd: string, args: string[]): Promise<void> => {
      expect(cmd).toBe("brush");
      expect(args[0]).toBe(job.datasetDir);
      // fake a >1MB export
      await writeFile(
        join(job.splatsDir, "export.ply"),
        Buffer.alloc(2 * 1024 * 1024),
      );
    };
    const result = await new BrushTrainBackend({}, run).train(job, poses);
    expect(result.plyPath).toBe(join(job.splatsDir, "export.ply"));
  });

  it("fails plainly when brush exports nothing usable", async () => {
    const { job, poses } = await makeJobWithPoses();
    const run = async (): Promise<void> => {
      await writeFile(join(job.splatsDir, "export.ply"), "tiny");
    };
    await expect(
      new BrushTrainBackend({}, run).train(job, poses),
    ).rejects.toThrow(/did not produce a usable splat/i);
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/backends/brush.js`.

- [ ] **Step 3: Implement `src/backends/train.ts` and `src/backends/brush.ts`**

`src/backends/train.ts`:

```ts
import type { JobPaths } from "../job.js";
import type { PoseResult } from "./pose.js";

export interface TrainResult {
  plyPath: string;
}

export interface TrainBackend {
  readonly name: string;
  train(job: JobPaths, poses: PoseResult): Promise<TrainResult>;
}
```

`src/backends/brush.ts`:

```ts
import { stat, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import type { JobPaths } from "../job.js";
import { runTool } from "../run-tool.js";
import type { PoseResult } from "./pose.js";
import type { TrainBackend, TrainResult } from "./train.js";

export class BrushTrainBackend implements TrainBackend {
  readonly name = "brush-local";
  constructor(
    private readonly opts: { totalSteps?: number } = {},
    private readonly run: typeof runTool = runTool,
  ) {}

  async train(job: JobPaths, _poses: PoseResult): Promise<TrainResult> {
    // Brush expects a COLMAP-layout dataset: dataset/{images,sparse}
    await rm(join(job.datasetDir, "images"), { force: true });
    await rm(join(job.datasetDir, "sparse"), { force: true });
    await symlink(job.framesDir, join(job.datasetDir, "images"), "dir");
    await symlink(
      join(job.colmapDir, "sparse"),
      join(job.datasetDir, "sparse"),
      "dir",
    );

    // Flag names verified in docs/spike-notes.md (Task 1). Adjust here if the spike found different ones.
    const args = [
      job.datasetDir,
      "--total-steps",
      String(this.opts.totalSteps ?? 18000),
      "--export-path",
      job.splatsDir,
      "--export-name",
      "export.ply",
    ];
    await this.run("brush", args, { logPath: join(job.logsDir, "brush.log") });

    const plyPath = join(job.splatsDir, "export.ply");
    const size = await stat(plyPath)
      .then((s) => s.size)
      .catch(() => 0);
    if (size < 1024 * 1024) {
      throw new Error(
        `Brush did not produce a usable splat file (${plyPath} is ${size} bytes). ` +
          `Training likely failed — see ${join(job.logsDir, "brush.log")}`,
      );
    }
    return { plyPath };
  }
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/pipeline/src/backends/train.ts packages/pipeline/src/backends/brush.ts packages/pipeline/test/brush.test.ts
git commit -m "feat: TrainBackend interface with local Brush implementation"
```

### Task 9: Export stage — scene package with metadata

**Files:**

- Create: `packages/pipeline/src/stages/export.ts`, `packages/pipeline/src/ply.ts`, `packages/pipeline/test/ply.test.ts`, `packages/pipeline/test/export.test.ts`

**Interfaces:**

- Consumes: `runTool` (Task 5), `JobPaths` (Task 4), `TrainResult` (Task 8)
- Produces:

  ```ts
  interface SceneMetadata {
    name: string;
    splats: string;                 // relative filename, "splats.spz"
    up: [number, number, number];   // [0,-1,0] — COLMAP/OpenCV convention is Y-down
    bounds: { min: [number, number, number]; max: [number, number, number] };
    start: { position: [number, number, number] };
    created: string;
    source: { frames: number };
  }
  plyBounds(plyPath: string): Promise<{ min: [number,number,number]; max: [number,number,number] }>
  exportScene(job: JobPaths, train: TrainResult, opts: { frames: number }, run?: typeof runTool): Promise<{ metadataPath: string; spzPath: string }>
  ```

  `exportScene` runs `npx @playcanvas/splat-transform <ply> <sceneDir>/splats.spz`, computes bounds from the source `.ply`, and writes `metadata.json` with start.position = bounds center. This file IS the scene-package contract — the viewer (Tasks 13–14) reads exactly this shape.

- [ ] **Step 1: Write failing ply-bounds test** (builds a tiny binary PLY in the test — this is also executable documentation of the format)

`packages/pipeline/test/ply.test.ts`:

```ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { plyBounds } from "../src/ply.js";

function tinyPly(points: [number, number, number][]): Buffer {
  const header = [
    "ply",
    "format binary_little_endian 1.0",
    `element vertex ${points.length}`,
    "property float x",
    "property float y",
    "property float z",
    "property float opacity",
    "end_header",
    "",
  ].join("\n");
  const body = Buffer.alloc(points.length * 4 * 4);
  points.forEach(([x, y, z], i) => {
    body.writeFloatLE(x, i * 16);
    body.writeFloatLE(y, i * 16 + 4);
    body.writeFloatLE(z, i * 16 + 8);
    body.writeFloatLE(1, i * 16 + 12);
  });
  return Buffer.concat([Buffer.from(header, "ascii"), body]);
}

describe("plyBounds", () => {
  it("computes min/max over vertex positions", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ply-"));
    const p = join(dir, "t.ply");
    await writeFile(
      p,
      tinyPly([
        [-1, 0, 2],
        [3, -2, 0],
        [0, 1, -4],
      ]),
    );
    const b = await plyBounds(p);
    expect(b.min).toEqual([-1, -2, -4]);
    expect(b.max).toEqual([3, 1, 2]);
  });
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/ply.js`.

- [ ] **Step 3: Implement `src/ply.ts`**

```ts
import { open } from "node:fs/promises";

/** Minimal binary-little-endian PLY reader: streams vertices, returns position bounds. */
export async function plyBounds(plyPath: string): Promise<{
  min: [number, number, number];
  max: [number, number, number];
}> {
  const fh = await open(plyPath, "r");
  try {
    // Read enough for any sane header
    const headBuf = Buffer.alloc(64 * 1024);
    await fh.read(headBuf, 0, headBuf.length, 0);
    const headText = headBuf.toString("ascii");
    const endMarker = "end_header\n";
    const endIdx = headText.indexOf(endMarker);
    if (endIdx === -1)
      throw new Error(`${plyPath}: not a PLY file (no end_header)`);
    const header = headText.slice(0, endIdx);
    if (!header.includes("binary_little_endian")) {
      throw new Error(`${plyPath}: only binary_little_endian PLY is supported`);
    }
    const vertexMatch = header.match(/element vertex (\d+)/);
    if (!vertexMatch) throw new Error(`${plyPath}: no vertex element`);
    const vertexCount = Number(vertexMatch[1]);
    // Count float properties per vertex; x,y,z must be the first three
    const props = [...header.matchAll(/property (\w+) (\w+)/g)].map((m) => ({
      type: m[1],
      name: m[2],
    }));
    if (
      props[0]?.name !== "x" ||
      props[1]?.name !== "y" ||
      props[2]?.name !== "z"
    ) {
      throw new Error(`${plyPath}: expected x,y,z as first vertex properties`);
    }
    if (props.some((p) => p.type !== "float")) {
      throw new Error(`${plyPath}: non-float vertex properties not supported`);
    }
    const stride = props.length * 4;
    const dataStart = endIdx + endMarker.length;

    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const CHUNK_VERTS = 65536;
    const chunk = Buffer.alloc(CHUNK_VERTS * stride);
    let done = 0;
    let offset = dataStart;
    while (done < vertexCount) {
      const count = Math.min(CHUNK_VERTS, vertexCount - done);
      const { bytesRead } = await fh.read(chunk, 0, count * stride, offset);
      if (bytesRead < count * stride)
        throw new Error(`${plyPath}: truncated vertex data`);
      for (let i = 0; i < count; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const v = chunk.readFloatLE(i * stride + axis * 4);
          if (v < min[axis]) min[axis] = v;
          if (v > max[axis]) max[axis] = v;
        }
      }
      done += count;
      offset += count * stride;
    }
    return { min, max };
  } finally {
    await fh.close();
  }
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Write failing export-stage test**

`packages/pipeline/test/export.test.ts`:

```ts
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createJob } from "../src/job.js";
import { exportScene } from "../src/stages/export.js";

function tinyPly(): Buffer {
  const header =
    "ply\nformat binary_little_endian 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nend_header\n";
  const body = Buffer.alloc(24);
  body.writeFloatLE(-2, 0);
  body.writeFloatLE(0, 4);
  body.writeFloatLE(-2, 8);
  body.writeFloatLE(2, 12);
  body.writeFloatLE(2, 16);
  body.writeFloatLE(2, 20);
  return Buffer.concat([Buffer.from(header, "ascii"), body]);
}

describe("exportScene", () => {
  it("compresses to spz and writes metadata with bounds and start position", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
    const video = join(videoDir, "room.mp4");
    await writeFile(video, "fake");
    const job = await createJob(jobsRoot, "kitchen", video);
    const plyPath = join(job.splatsDir, "export.ply");
    await writeFile(plyPath, tinyPly());

    const run = async (cmd: string, args: string[]): Promise<void> => {
      expect(cmd).toBe("npx");
      expect(args).toContain("@playcanvas/splat-transform");
      await writeFile(args[args.length - 1], "fake spz bytes");
    };

    const { metadataPath, spzPath } = await exportScene(
      job,
      { plyPath },
      { frames: 42 },
      run,
    );
    expect(spzPath).toBe(join(job.sceneDir, "splats.spz"));
    const meta = JSON.parse(await readFile(metadataPath, "utf8"));
    expect(meta.name).toBe("kitchen");
    expect(meta.splats).toBe("splats.spz");
    expect(meta.up).toEqual([0, -1, 0]);
    expect(meta.bounds.min).toEqual([-2, 0, -2]);
    expect(meta.bounds.max).toEqual([2, 2, 2]);
    expect(meta.start.position).toEqual([0, 1, 0]);
    expect(meta.source.frames).toBe(42);
  });
});
```

- [ ] **Step 6: Run test, verify it fails**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/stages/export.js`.

- [ ] **Step 7: Implement `src/stages/export.ts`**

```ts
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { JobPaths } from "../job.js";
import { plyBounds } from "../ply.js";
import { runTool } from "../run-tool.js";
import type { TrainResult } from "../backends/train.js";

export interface SceneMetadata {
  name: string;
  splats: string;
  up: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  start: { position: [number, number, number] };
  created: string;
  source: { frames: number };
}

export async function exportScene(
  job: JobPaths,
  train: TrainResult,
  opts: { frames: number },
  run: typeof runTool = runTool,
): Promise<{ metadataPath: string; spzPath: string }> {
  const spzPath = join(job.sceneDir, "splats.spz");
  await run(
    "npx",
    ["--yes", "@playcanvas/splat-transform", train.plyPath, spzPath],
    {
      logPath: join(job.logsDir, "splat-transform.log"),
    },
  );

  const bounds = await plyBounds(train.plyPath);
  const center: [number, number, number] = [
    (bounds.min[0] + bounds.max[0]) / 2,
    (bounds.min[1] + bounds.max[1]) / 2,
    (bounds.min[2] + bounds.max[2]) / 2,
  ];
  const name = job.root.split("/").filter(Boolean).pop() ?? "scene";
  const metadata: SceneMetadata = {
    name,
    splats: "splats.spz",
    up: [0, -1, 0], // COLMAP/OpenCV: Y points down; viewer flips the scene accordingly
    bounds,
    start: { position: center },
    created: new Date().toISOString(),
    source: { frames: opts.frames },
  };
  const metadataPath = join(job.sceneDir, "metadata.json");
  await writeFile(metadataPath, JSON.stringify(metadata, null, 2));
  return { metadataPath, spzPath };
}
```

- [ ] **Step 8: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add packages/pipeline/src/ply.ts packages/pipeline/src/stages/export.ts packages/pipeline/test/ply.test.ts packages/pipeline/test/export.test.ts
git commit -m "feat: export stage producing the scene package contract"
```

### Task 10: CLI orchestration (`spaces build`)

**Files:**

- Create: `packages/pipeline/src/pipeline.ts`, `packages/pipeline/src/cli.ts`, `packages/pipeline/test/pipeline.test.ts`

**Interfaces:**

- Consumes: everything from Tasks 4–9
- Produces:

  ```ts
  interface PipelineDeps { pose: PoseBackend; train: TrainBackend; extract: typeof extractFrames; exporter: typeof exportScene; }
  runPipeline(jobsRoot: string, name: string, videoPath: string, deps: PipelineDeps, log?: (msg: string) => void): Promise<JobPaths>
  ```

  CLI: `spaces build <video> --name <job-name> [--jobs-root ./jobs] [--fps 3] [--steps 18000]`. Each stage: skip if manifest says done, else run, mark done/failed. A failed stage records the error in the manifest and rethrows.

- [ ] **Step 1: Write failing orchestration tests** (all stages mocked — tests verify ordering, resume, and failure recording)

`packages/pipeline/test/pipeline.test.ts`:

```ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { jobPaths, loadManifest, markStage } from "../src/job.js";
import { runPipeline, type PipelineDeps } from "../src/pipeline.js";

async function fakeVideo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "vid-"));
  const p = join(dir, "room.mp4");
  await writeFile(p, "fake");
  return p;
}

function fakeDeps(callLog: string[]): PipelineDeps {
  return {
    extract: async () => {
      callLog.push("frames");
      return { kept: 5, dropped: 1 };
    },
    pose: {
      name: "fake",
      estimatePoses: async (job) => {
        callLog.push("poses");
        return {
          modelDir: join(job.colmapDir, "sparse", "0"),
          registeredImages: 5,
          totalImages: 5,
        };
      },
    },
    train: {
      name: "fake",
      train: async (job) => {
        callLog.push("train");
        return { plyPath: join(job.splatsDir, "export.ply") };
      },
    },
    exporter: async (job) => {
      callLog.push("export");
      return {
        metadataPath: join(job.sceneDir, "metadata.json"),
        spzPath: join(job.sceneDir, "splats.spz"),
      };
    },
  };
}

describe("runPipeline", () => {
  it("runs all stages in order and marks them done", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const calls: string[] = [];
    const paths = await runPipeline(
      jobsRoot,
      "kitchen",
      await fakeVideo(),
      fakeDeps(calls),
    );
    expect(calls).toEqual(["frames", "poses", "train", "export"]);
    const m = await loadManifest(paths);
    expect(Object.values(m.stages).every((s) => s.status === "done")).toBe(
      true,
    );
  });

  it("skips stages already done (resume)", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const video = await fakeVideo();
    const calls1: string[] = [];
    await runPipeline(jobsRoot, "kitchen", video, fakeDeps(calls1));
    // reset only the export stage
    await markStage(jobPaths(jobsRoot, "kitchen"), "export", {
      status: "pending",
    });
    const calls2: string[] = [];
    await runPipeline(jobsRoot, "kitchen", video, fakeDeps(calls2));
    expect(calls2).toEqual(["export"]);
  });

  it("records the error and rethrows when a stage fails", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const deps = fakeDeps([]);
    deps.train = {
      name: "fake",
      train: async () => {
        throw new Error("GPU went on holiday");
      },
    };
    await expect(
      runPipeline(jobsRoot, "kitchen", await fakeVideo(), deps),
    ).rejects.toThrow("GPU went on holiday");
    const m = await loadManifest(jobPaths(jobsRoot, "kitchen"));
    expect(m.stages.train.status).toBe("failed");
    expect(m.stages.train.error).toContain("GPU went on holiday");
    expect(m.stages.poses.status).toBe("done");
  });
});
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/pipeline.js`.

- [ ] **Step 3: Implement `src/pipeline.ts`**

```ts
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { PoseBackend, PoseResult } from "./backends/pose.js";
import type { TrainBackend, TrainResult } from "./backends/train.js";
import {
  createJob,
  isStageDone,
  loadManifest,
  markStage,
  type JobPaths,
  type StageName,
} from "./job.js";
import type { extractFrames } from "./stages/frames.js";
import type { exportScene } from "./stages/export.js";

export interface PipelineDeps {
  extract: typeof extractFrames;
  pose: PoseBackend;
  train: TrainBackend;
  exporter: typeof exportScene;
}

export async function runPipeline(
  jobsRoot: string,
  name: string,
  videoPath: string,
  deps: PipelineDeps,
  log: (msg: string) => void = () => {},
): Promise<JobPaths> {
  const job = await createJob(jobsRoot, name, videoPath);

  const runStage = async <T>(
    stage: StageName,
    fn: () => Promise<T>,
  ): Promise<T | undefined> => {
    const m = await loadManifest(job);
    if (isStageDone(m, stage)) {
      log(`[${stage}] already done — skipping`);
      return undefined;
    }
    log(`[${stage}] running…`);
    try {
      const result = await fn();
      await markStage(job, stage, {
        status: "done",
        completedAt: new Date().toISOString(),
      });
      log(`[${stage}] done`);
      return result;
    } catch (err) {
      await markStage(job, stage, { status: "failed", error: String(err) });
      throw err;
    }
  };

  await runStage("frames", () => deps.extract(job));
  const poseResult = await runStage("poses", () =>
    deps.pose.estimatePoses(job),
  );
  const poses: PoseResult = poseResult ?? {
    modelDir: join(job.colmapDir, "sparse", "0"),
    registeredImages: 0,
    totalImages: 0,
  };
  const trainResult = await runStage("train", () =>
    deps.train.train(job, poses),
  );
  const train: TrainResult = trainResult ?? {
    plyPath: join(job.splatsDir, "export.ply"),
  };
  await runStage("export", async () => {
    const frames = (await readdir(job.framesDir)).filter((f) =>
      f.endsWith(".jpg"),
    ).length;
    return deps.exporter(job, train, { frames });
  });
  return job;
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 5: Implement `src/cli.ts`** (wiring only — no unit test; Task 11 exercises it for real)

```ts
#!/usr/bin/env node
import { Command } from "commander";
import { resolve } from "node:path";
import { BrushTrainBackend } from "./backends/brush.js";
import { ColmapPoseBackend } from "./backends/colmap.js";
import { runPipeline } from "./pipeline.js";
import { extractFrames } from "./stages/frames.js";
import { exportScene } from "./stages/export.js";

const program = new Command();
program
  .name("spaces")
  .description("Turn a room video into a walkable 3D scene");

program
  .command("build")
  .argument("<video>", "path to the input video")
  .requiredOption("--name <name>", "job name, e.g. kitchen")
  .option("--jobs-root <dir>", "where job workspaces live", "./jobs")
  .option("--fps <n>", "frames per second to extract", "3")
  .option("--steps <n>", "training steps", "18000")
  .action(
    async (
      video: string,
      opts: { name: string; jobsRoot: string; fps: string; steps: string },
    ) => {
      const started = Date.now();
      try {
        const job = await runPipeline(
          resolve(opts.jobsRoot),
          opts.name,
          resolve(video),
          {
            extract: (job) => extractFrames(job, { fps: Number(opts.fps) }),
            pose: new ColmapPoseBackend(),
            train: new BrushTrainBackend({ totalSteps: Number(opts.steps) }),
            exporter: exportScene,
          },
          (msg) => console.log(msg),
        );
        const mins = ((Date.now() - started) / 60000).toFixed(1);
        console.log(`\nScene package ready: ${job.sceneDir} (${mins} min)`);
      } catch (err) {
        console.error(
          `\nBuild failed: ${err instanceof Error ? err.message : err}`,
        );
        process.exitCode = 1;
      }
    },
  );

program.parse();
```

- [ ] **Step 6: Typecheck and run full suite**

Run: `npm run build -w @spaces/pipeline && npm test -w @spaces/pipeline`
Expected: compiles, all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/pipeline/src/pipeline.ts packages/pipeline/src/cli.ts packages/pipeline/test/pipeline.test.ts
git commit -m "feat: spaces build CLI orchestrating the full pipeline with resume"
```

### Task 11: Real end-to-end pipeline run

Manual verification task — Milestone 1 exit gate.

**Files:**

- Modify: `docs/spike-notes.md` (add "Pipeline run" section)

**Interfaces:**

- Consumes: the CLI (Task 10), the spike video from Task 2
- Produces: a real `jobs/<name>/scene/{splats.spz, metadata.json}` used by Milestone 2 tasks

- [ ] **Step 1: Run the pipeline on the spike video**

```bash
npm run dev -w @spaces/pipeline -- build spike/room.mp4 --name spikeroom
```

Expected: stages run in order with progress lines; scene package appears at `jobs/spikeroom/scene/`.

- [ ] **Step 2: Verify resume**

Re-run the same command. Expected: all four stages print "already done — skipping" and it finishes in seconds.

- [ ] **Step 3: Sanity-check the outputs**

```bash
ls -lh jobs/spikeroom/scene/
cat jobs/spikeroom/scene/metadata.json
```

Expected: `splats.spz` several MB (much smaller than the `.ply`), metadata has plausible bounds (a room is a few units across, not 0.0001 or 10000).

- [ ] **Step 4: Record timings in docs/spike-notes.md and commit**

```bash
git add docs/spike-notes.md
git commit -m "docs: record end-to-end pipeline timings (Milestone 1 complete)"
```

---

## Milestone 2 — Viewer MVP

### Task 12: Splat renderer library evaluation (decision task)

Decision task from spec §3: pick Spark vs GaussianSplats3D. Timeboxed to ~1 hour.

**Files:**

- Create: `docs/decisions/2026-XX-XX-splat-renderer.md` (fill in actual date)

**Interfaces:**

- Consumes: real scene package from Task 11
- Produces: a decision doc naming the library Tasks 14+ import. **The plan's code in Task 14 assumes Spark (`@sparkjsdev/spark`); if the eval picks GaussianSplats3D, Task 14's implementer swaps the `SparkSplatRenderer` internals for `@mkkellogg/gaussian-splats-3d`'s `Viewer`/`DropInViewer` behind the same `SplatRenderer` interface — the interface and all other tasks are unchanged.**

- [ ] **Step 1: Scratch-test Spark** — in a throwaway Vite app (`npm create vite@latest scratch-spark -- --template vanilla-ts` inside the gitignored `spike/` dir), install `three @sparkjsdev/spark`, load `jobs/spikeroom/scene/splats.spz` with `new SplatMesh({ url })`, confirm it renders and note FPS (Chrome dev tools) on desktop + iPhone Safari via LAN.

- [ ] **Step 2: Scratch-test GaussianSplats3D** — same scratch approach with `@mkkellogg/gaussian-splats-3d`; note that it may need the `.ply` instead of `.spz` (its loaders support .ply/.splat/.ksplat) — if `.spz` is unsupported, that is a significant minus per the spec's criteria.

- [ ] **Step 3: Decide and document** — criteria from spec §3: `.spz` support, mobile Safari performance, maintenance activity (check repo commit recency). Write `docs/decisions/2026-XX-XX-splat-renderer.md` with a table of the three criteria and the verdict.

- [ ] **Step 4: Commit**

```bash
git add docs/decisions/
git commit -m "docs: splat renderer library decision"
```

### Task 13: Viewer scaffold with scene loading

**Files:**

- Create: `packages/viewer/package.json`, `packages/viewer/tsconfig.json`, `packages/viewer/index.html`, `packages/viewer/src/main.ts`, `packages/viewer/src/scene-loader.ts`, `packages/viewer/src/types.ts`, `packages/viewer/vite.config.ts`, `packages/viewer/test/scene-loader.test.ts`

**Interfaces:**

- Consumes: scene package contract (`SceneMetadata` shape from Task 9)
- Produces:

  ```ts
  // types.ts — mirror of the pipeline's SceneMetadata (duplicated on purpose: the JSON file is the contract, not shared TS code)
  interface SceneMetadata { name: string; splats: string; up: [number,number,number]; bounds: {min:[number,number,number]; max:[number,number,number]}; start: {position:[number,number,number]}; created: string; source: {frames: number}; }
  loadSceneMetadata(baseUrl: string, fetchFn?: typeof fetch): Promise<SceneMetadata>  // scene-loader.ts; validates required fields, throws readable errors
  sceneBaseUrl(): string  // reads ?scene=<name> query param → `/scenes/<name>`
  ```

  Scenes are served from `packages/viewer/public/scenes/<name>/` (Task 18 fills that folder). Vite serves `public/` verbatim.

- [ ] **Step 1: Scaffold the package**

`packages/viewer/package.json`:

```json
{
  "name": "@spaces/viewer",
  "version": "0.0.1",
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "test": "vitest run" },
  "dependencies": { "three": "^0.165.0" },
  "devDependencies": {
    "@types/three": "^0.165.0",
    "typescript": "^5.4.0",
    "vite": "^5.2.0",
    "vitest": "^1.6.0"
  }
}
```

`packages/viewer/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM"],
    "noEmit": true
  },
  "include": ["src", "test"]
}
```

`packages/viewer/vite.config.ts`:

```ts
import { defineConfig } from "vite";
export default defineConfig({ server: { host: true } }); // host:true → test on iPhone over LAN
```

`packages/viewer/index.html`:

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1"
    />
    <title>3DSpacesFromVids</title>
    <style>
      body {
        margin: 0;
        overflow: hidden;
        background: #111;
        color: #eee;
        font-family: system-ui;
      }
      #overlay {
        position: fixed;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        background: #111;
        transition: opacity 0.3s;
      }
      #overlay.hidden {
        opacity: 0;
        pointer-events: none;
      }
      #bar {
        width: 240px;
        height: 6px;
        background: #333;
        border-radius: 3px;
        overflow: hidden;
      }
      #bar > div {
        height: 100%;
        width: 0%;
        background: #6cf;
      }
      #mode {
        position: fixed;
        top: 12px;
        right: 12px;
        z-index: 10;
      }
    </style>
  </head>
  <body>
    <div id="overlay">
      <div id="status">Loading scene…</div>
      <div id="bar"><div></div></div>
    </div>
    <button id="mode">Mode: Orbit</button>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Write failing scene-loader tests**

`packages/viewer/test/scene-loader.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { loadSceneMetadata } from "../src/scene-loader.js";

const VALID = {
  name: "spikeroom",
  splats: "splats.spz",
  up: [0, -1, 0],
  bounds: { min: [-2, -1, -2], max: [2, 1, 2] },
  start: { position: [0, 0, 0] },
  created: "2026-08-21T00:00:00Z",
  source: { frames: 100 },
};

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), { status })) as typeof fetch;
}

describe("loadSceneMetadata", () => {
  it("returns parsed metadata", async () => {
    const meta = await loadSceneMetadata(
      "/scenes/spikeroom",
      fakeFetch(200, VALID),
    );
    expect(meta.name).toBe("spikeroom");
    expect(meta.splats).toBe("splats.spz");
  });

  it("throws readable error on 404", async () => {
    await expect(
      loadSceneMetadata("/scenes/nope", fakeFetch(404, {})),
    ).rejects.toThrow(/scene not found/i);
  });

  it("throws readable error on malformed metadata", async () => {
    await expect(
      loadSceneMetadata("/scenes/bad", fakeFetch(200, { name: "x" })),
    ).rejects.toThrow(/invalid metadata/i);
  });
});
```

- [ ] **Step 3: Run tests, verify they fail**

Run: `npm test -w @spaces/viewer`
Expected: FAIL — cannot resolve `../src/scene-loader.js`.

- [ ] **Step 4: Implement `src/types.ts` and `src/scene-loader.ts`**

`src/types.ts`:

```ts
export interface SceneMetadata {
  name: string;
  splats: string;
  up: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  start: { position: [number, number, number] };
  created: string;
  source: { frames: number };
}
```

`src/scene-loader.ts`:

```ts
import type { SceneMetadata } from "./types.js";

export function sceneBaseUrl(): string {
  const name =
    new URLSearchParams(window.location.search).get("scene") ?? "spikeroom";
  return `/scenes/${name}`;
}

export async function loadSceneMetadata(
  baseUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<SceneMetadata> {
  const res = await fetchFn(`${baseUrl}/metadata.json`);
  if (res.status === 404)
    throw new Error(
      `Scene not found at ${baseUrl} — did you run 'spaces publish'?`,
    );
  if (!res.ok)
    throw new Error(`Failed to load scene metadata (HTTP ${res.status})`);
  const meta = (await res.json()) as Partial<SceneMetadata>;
  if (!meta.splats || !meta.bounds || !meta.start || !meta.up) {
    throw new Error(
      `Invalid metadata at ${baseUrl}/metadata.json — missing required fields`,
    );
  }
  return meta as SceneMetadata;
}
```

- [ ] **Step 5: Implement minimal `src/main.ts`** (three.js scene, placeholder cube at start position — proves the render loop before splats arrive in Task 14)

```ts
import * as THREE from "three";
import { loadSceneMetadata, sceneBaseUrl } from "./scene-loader.js";

const overlay = document.getElementById("overlay") as HTMLDivElement;
const statusEl = document.getElementById("status") as HTMLDivElement;

async function boot(): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.05,
    200,
  );

  const meta = await loadSceneMetadata(sceneBaseUrl());
  camera.position.set(
    meta.start.position[0],
    meta.start.position[1],
    meta.start.position[2] + 2,
  );

  // Placeholder until Task 14: a cube at the start position
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshNormalMaterial(),
  );
  cube.position.set(...meta.start.position);
  scene.add(cube);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  overlay.classList.add("hidden");
  renderer.setAnimationLoop(() => {
    cube.rotation.y += 0.01;
    renderer.render(scene, camera);
  });
}

boot().catch((err: Error) => {
  statusEl.textContent = err.message;
});
```

- [ ] **Step 6: Run tests + manual check**

Run: `npm test -w @spaces/viewer`
Expected: PASS.

Manual: copy `jobs/spikeroom/scene/` to `packages/viewer/public/scenes/spikeroom/`, run `npm run dev -w @spaces/viewer`, open `http://localhost:5173/?scene=spikeroom`. Expected: spinning cube; with `?scene=nope`: readable "Scene not found" message in the overlay.

- [ ] **Step 7: Commit** (add `packages/viewer/public/scenes/` to `.gitignore` — scene packages are build artifacts)

```bash
git add packages/viewer .gitignore
git commit -m "feat: viewer scaffold with scene metadata loading"
```

### Task 14: SplatRenderer wrapper + real splat rendering

**Files:**

- Create: `packages/viewer/src/splat-renderer.ts`
- Modify: `packages/viewer/src/main.ts` (replace placeholder cube), `packages/viewer/package.json` (add the library chosen in Task 12)

**Interfaces:**

- Consumes: Task 12 decision, `SceneMetadata` (Task 13)
- Produces:

  ```ts
  interface SplatRenderer {
    load(url: string, onProgress: (fraction: number) => void): Promise<THREE.Object3D>;
    dispose(): void;
  }
  class SparkSplatRenderer implements SplatRenderer  // swap internals if Task 12 chose differently
  ```

  The returned Object3D is added to the scene by main.ts; the up-axis flip lives in main.ts, not the renderer.

- [ ] **Step 1: Install the chosen library**

```bash
npm install @sparkjsdev/spark -w @spaces/viewer
```

- [ ] **Step 2: Implement `src/splat-renderer.ts`**

```ts
import * as THREE from "three";
import { SplatMesh } from "@sparkjsdev/spark";

export interface SplatRenderer {
  load(
    url: string,
    onProgress: (fraction: number) => void,
  ): Promise<THREE.Object3D>;
  dispose(): void;
}

export class SparkSplatRenderer implements SplatRenderer {
  private mesh: SplatMesh | null = null;

  async load(
    url: string,
    onProgress: (fraction: number) => void,
  ): Promise<THREE.Object3D> {
    // Fetch manually so we get real progress; hand Spark the bytes.
    const res = await fetch(url);
    if (!res.ok || !res.body)
      throw new Error(`Failed to download splats (HTTP ${res.status})`);
    const total = Number(res.headers.get("content-length") ?? 0);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      if (total > 0) onProgress(received / total);
    }
    const bytes = new Uint8Array(received);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.length;
    }

    this.mesh = new SplatMesh({
      fileBytes: bytes,
      fileName: url.split("/").pop(),
    });
    await this.mesh.initialized;
    return this.mesh;
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
  }
}
```

(If Spark's constructor API differs in the installed version — check `node_modules/@sparkjsdev/spark/dist/*.d.ts` — adapt inside this class only. If Task 12 chose GaussianSplats3D, reimplement this class with its `DropInViewer.addSplatScene(url, { onProgress })` instead. Nothing outside this file changes.)

- [ ] **Step 3: Wire into `src/main.ts`** (replace the placeholder-cube block)

```ts
import { SparkSplatRenderer } from "./splat-renderer.js";

// inside boot(), replacing the cube block:
const barFill = document.querySelector("#bar > div") as HTMLDivElement;
const splatRenderer = new SparkSplatRenderer();
const splats = await splatRenderer.load(
  `${sceneBaseUrl()}/${meta.splats}`,
  (f) => {
    barFill.style.width = `${Math.round(f * 100)}%`;
    statusEl.textContent = `Loading splats… ${Math.round(f * 100)}%`;
  },
);
// COLMAP convention is Y-down (metadata.up = [0,-1,0]); flip to three.js Y-up:
const root = new THREE.Group();
root.add(splats);
if (meta.up[1] === -1) root.rotation.x = Math.PI;
scene.add(root);
```

Also remove the `cube.rotation` line from the animation loop (plain `renderer.render(scene, camera)` remains).

- [ ] **Step 4: Manual verification checklist**

Run `npm run dev -w @spaces/viewer`, open `?scene=spikeroom`:

- [ ] progress bar advances during download, overlay disappears after
- [ ] the room renders photorealistically, right-side up
- [ ] 30+ FPS on the Mac (Chrome dev tools performance monitor)
- [ ] loads on iPhone Safari via LAN IP (slower is fine; it must not crash)

- [ ] **Step 5: Commit**

```bash
git add packages/viewer
git commit -m "feat: real splat rendering behind SplatRenderer wrapper"
```

### Task 15: Orbit mode

**Files:**

- Create: `packages/viewer/src/controls/orbit.ts`, `packages/viewer/src/controls/mode.ts`
- Modify: `packages/viewer/src/main.ts`

**Interfaces:**

- Consumes: three.js camera/renderer from main.ts, `SceneMetadata.bounds`
- Produces:

  ```ts
  interface ViewMode { name: "orbit" | "walk"; enable(): void; disable(): void; update(dt: number): void; }
  class OrbitMode implements ViewMode  // constructor(camera, domElement, target: THREE.Vector3)
  class ModeSwitcher { constructor(modes: ViewMode[], button: HTMLButtonElement); update(dt: number): void; }
  ```

  `ModeSwitcher` cycles modes on button click, enabling one at a time; `main.ts` calls `switcher.update(dt)` each frame. Task 16 adds `WalkMode` as the second entry in the same array.

- [ ] **Step 1: Implement `src/controls/mode.ts`**

```ts
export interface ViewMode {
  name: "orbit" | "walk";
  enable(): void;
  disable(): void;
  update(dt: number): void;
}

export class ModeSwitcher {
  private active = 0;
  constructor(
    private readonly modes: ViewMode[],
    button: HTMLButtonElement,
  ) {
    button.textContent = `Mode: ${this.label()}`;
    button.addEventListener("click", () => {
      this.modes[this.active].disable();
      this.active = (this.active + 1) % this.modes.length;
      this.modes[this.active].enable();
      button.textContent = `Mode: ${this.label()}`;
    });
    this.modes[0].enable();
  }
  private label(): string {
    const n = this.modes[this.active].name;
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  update(dt: number): void {
    this.modes[this.active].update(dt);
  }
}
```

- [ ] **Step 2: Implement `src/controls/orbit.ts`**

```ts
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ViewMode } from "./mode.js";

export class OrbitMode implements ViewMode {
  readonly name = "orbit";
  private readonly controls: OrbitControls;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    target: THREE.Vector3,
  ) {
    this.controls = new OrbitControls(camera, domElement);
    this.controls.target.copy(target);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
  }
  enable(): void {
    this.controls.enabled = true;
  }
  disable(): void {
    this.controls.enabled = false;
  }
  update(): void {
    this.controls.update();
  }
}
```

- [ ] **Step 3: Wire into `src/main.ts`**

```ts
import * as THREE from "three";
import { ModeSwitcher } from "./controls/mode.js";
import { OrbitMode } from "./controls/orbit.js";

// after splats are added to the scene:
const center = new THREE.Vector3(
  (meta.bounds.min[0] + meta.bounds.max[0]) / 2,
  (meta.bounds.min[1] + meta.bounds.max[1]) / 2,
  (meta.bounds.min[2] + meta.bounds.max[2]) / 2,
);
const orbit = new OrbitMode(camera, renderer.domElement, center);
const switcher = new ModeSwitcher(
  [orbit],
  document.getElementById("mode") as HTMLButtonElement,
);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  switcher.update(clock.getDelta());
  renderer.render(scene, camera);
});
```

- [ ] **Step 4: Manual verification checklist**

- [ ] drag rotates around the room's center, wheel zooms, damping feels smooth
- [ ] works with touch (one-finger rotate, pinch zoom) on iPhone

- [ ] **Step 5: Commit**

```bash
git add packages/viewer
git commit -m "feat: orbit mode with mode switcher"
```

### Task 16: Walk mode (desktop)

**Files:**

- Create: `packages/viewer/src/controls/walk.ts`, `packages/viewer/test/walk-math.test.ts`
- Modify: `packages/viewer/src/main.ts`

**Interfaces:**

- Consumes: `ViewMode` (Task 15), `SceneMetadata` (bounds + start)
- Produces:

  ```ts
  class WalkMode implements ViewMode
  // constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement, opts: { start: THREE.Vector3; eyeHeight: number; floorY: number; bounds: THREE.Box3 })
  moveVector(keys: Set<string>, yaw: number, speed: number, dt: number): { dx: number; dz: number }
  // pure function: WASD/arrows state + camera yaw → world-space horizontal displacement (exported for unit testing)
  ```

  POC rules per spec §3: pointer-lock mouse look; WASD/arrows; eye fixed at `floorY + eyeHeight` (floorY = bounds.min.y after up-flip, eyeHeight 1.6 units); movement clamped to bounds XZ (no wall collision yet — walking through walls allowed, but not out into the void).

- [ ] **Step 1: Write failing test for the movement math**

`packages/viewer/test/walk-math.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { moveVector } from "../src/controls/walk.js";

describe("moveVector", () => {
  it("W moves along -Z when facing forward (yaw 0)", () => {
    const { dx, dz } = moveVector(new Set(["KeyW"]), 0, 2, 0.5);
    expect(dx).toBeCloseTo(0);
    expect(dz).toBeCloseTo(-1); // speed 2 * dt 0.5
  });

  it("W moves along -X when turned 90° left (yaw +π/2)", () => {
    const { dx, dz } = moveVector(new Set(["KeyW"]), Math.PI / 2, 2, 0.5);
    expect(dx).toBeCloseTo(-1);
    expect(dz).toBeCloseTo(0);
  });

  it("opposite keys cancel", () => {
    const { dx, dz } = moveVector(new Set(["KeyW", "KeyS"]), 0, 2, 0.5);
    expect(dx).toBeCloseTo(0);
    expect(dz).toBeCloseTo(0);
  });

  it("diagonal movement is normalized (no speed boost)", () => {
    const { dx, dz } = moveVector(new Set(["KeyW", "KeyD"]), 0, 2, 0.5);
    expect(Math.hypot(dx, dz)).toBeCloseTo(1);
  });
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -w @spaces/viewer`
Expected: FAIL — cannot resolve `../src/controls/walk.js`.

- [ ] **Step 3: Implement `src/controls/walk.ts`**

```ts
import * as THREE from "three";
import type { ViewMode } from "./mode.js";

/** Pure movement math: pressed key codes + yaw → world-space horizontal displacement. */
export function moveVector(
  keys: Set<string>,
  yaw: number,
  speed: number,
  dt: number,
): { dx: number; dz: number } {
  let forward = 0;
  let strafe = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) forward += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) forward -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) strafe += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) strafe -= 1;
  const len = Math.hypot(forward, strafe);
  if (len === 0) return { dx: 0, dz: 0 };
  forward /= len;
  strafe /= len;
  const dist = speed * dt;
  // camera looks along -Z at yaw 0; yaw rotates around +Y
  const dx = (-forward * Math.sin(yaw) + strafe * Math.cos(yaw)) * dist;
  const dz = (-forward * Math.cos(yaw) - strafe * Math.sin(yaw)) * dist;
  return { dx, dz };
}

export class WalkMode implements ViewMode {
  readonly name = "walk";
  private readonly keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private enabled = false;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly domElement: HTMLElement,
    private readonly opts: {
      start: THREE.Vector3;
      eyeHeight: number;
      floorY: number;
      bounds: THREE.Box3;
    },
  ) {
    document.addEventListener(
      "keydown",
      (e) => this.enabled && this.keys.add(e.code),
    );
    document.addEventListener("keyup", (e) => this.keys.delete(e.code));
    document.addEventListener("mousemove", (e) => {
      if (!this.enabled || document.pointerLockElement !== this.domElement)
        return;
      this.yaw -= e.movementX * 0.002;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * 0.002,
        -1.4,
        1.4,
      );
    });
    this.domElement.addEventListener("click", () => {
      if (this.enabled && document.pointerLockElement !== this.domElement) {
        this.domElement.requestPointerLock();
      }
    });
  }

  enable(): void {
    this.enabled = true;
    this.camera.position.set(
      this.opts.start.x,
      this.opts.floorY + this.opts.eyeHeight,
      this.opts.start.z,
    );
    this.applyLook();
  }

  disable(): void {
    this.enabled = false;
    this.keys.clear();
    if (document.pointerLockElement === this.domElement)
      document.exitPointerLock();
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const { dx, dz } = moveVector(this.keys, this.yaw, 2.0, dt);
    const p = this.camera.position;
    p.x = THREE.MathUtils.clamp(
      p.x + dx,
      this.opts.bounds.min.x,
      this.opts.bounds.max.x,
    );
    p.z = THREE.MathUtils.clamp(
      p.z + dz,
      this.opts.bounds.min.z,
      this.opts.bounds.max.z,
    );
    p.y = this.opts.floorY + this.opts.eyeHeight;
    this.applyLook();
  }

  private applyLook(): void {
    this.camera.quaternion.setFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"),
    );
  }
}
```

- [ ] **Step 4: Run test, verify pass**

Run: `npm test -w @spaces/viewer`
Expected: PASS.

- [ ] **Step 5: Wire into `src/main.ts`**

```ts
import { WalkMode } from "./controls/walk.js";

// NOTE: bounds/start come from metadata in COLMAP space; the up-flip (rotation.x = π)
// maps a point (x, y, z) to (x, -y, -z). Transform before use:
const flip = meta.up[1] === -1;
const worldBounds = new THREE.Box3(
  new THREE.Vector3(
    meta.bounds.min[0],
    flip ? -meta.bounds.max[1] : meta.bounds.min[1],
    flip ? -meta.bounds.max[2] : meta.bounds.min[2],
  ),
  new THREE.Vector3(
    meta.bounds.max[0],
    flip ? -meta.bounds.min[1] : meta.bounds.max[1],
    flip ? -meta.bounds.min[2] : meta.bounds.max[2],
  ),
);
const worldStart = new THREE.Vector3(
  meta.start.position[0],
  flip ? -meta.start.position[1] : meta.start.position[1],
  flip ? -meta.start.position[2] : meta.start.position[2],
);
const walk = new WalkMode(camera, renderer.domElement, {
  start: worldStart,
  eyeHeight: 1.6,
  floorY: worldBounds.min.y,
  bounds: worldBounds,
});
const switcher = new ModeSwitcher(
  [orbit, walk],
  document.getElementById("mode") as HTMLButtonElement,
);
```

(Replaces the single-mode `ModeSwitcher([orbit], …)` line from Task 15.)

- [ ] **Step 6: Manual verification checklist**

- [ ] switching to Walk drops you at the start position at eye height
- [ ] click locks the pointer; mouse looks around; Esc releases
- [ ] WASD + arrows walk; diagonal isn't faster; you cannot leave the scene bounds
- [ ] eye height stays constant (no flying/sinking)

- [ ] **Step 7: Commit**

```bash
git add packages/viewer
git commit -m "feat: first-person walk mode with pointer lock and tested movement math"
```

### Task 17: Walk mode (mobile touch)

**Files:**

- Create: `packages/viewer/src/controls/touch.ts`
- Modify: `packages/viewer/src/controls/walk.ts` (accept an external movement source), `packages/viewer/index.html` (joystick container)

**Interfaces:**

- Consumes: `WalkMode` (Task 16)
- Produces:

  ```ts
  class TouchInput {
    constructor(container: HTMLElement); // renders a simple left-thumb joystick (DOM/CSS, no library)
    readonly axis: { forward: number; strafe: number }; // -1..1, read by WalkMode each frame
    readonly look: { dYaw: number; dPitch: number }; // accumulated right-half drag deltas, consumed (reset) on read
    setVisible(v: boolean): void;
  }
  ```

  `WalkMode.update()` adds `touch.axis` to the keyboard vector and applies `touch.look` deltas. Joystick shows only in walk mode on touch devices (`"ontouchstart" in window`).

- [ ] **Step 1: Implement `src/controls/touch.ts`**

```ts
export class TouchInput {
  readonly axis = { forward: 0, strafe: 0 };
  private lookDelta = { dYaw: 0, dPitch: 0 };
  private readonly base: HTMLDivElement;
  private readonly stick: HTMLDivElement;
  private joyTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lookLast = { x: 0, y: 0 };

  constructor(container: HTMLElement) {
    this.base = document.createElement("div");
    this.base.style.cssText =
      "position:fixed;left:24px;bottom:24px;width:110px;height:110px;border-radius:50%;background:rgba(255,255,255,0.15);display:none;touch-action:none;z-index:20";
    this.stick = document.createElement("div");
    this.stick.style.cssText =
      "position:absolute;left:35px;top:35px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,0.5)";
    this.base.appendChild(this.stick);
    container.appendChild(this.base);

    container.addEventListener("touchstart", (e) => this.onTouchStart(e), {
      passive: false,
    });
    container.addEventListener("touchmove", (e) => this.onTouchMove(e), {
      passive: false,
    });
    container.addEventListener("touchend", (e) => this.onTouchEnd(e));
    container.addEventListener("touchcancel", (e) => this.onTouchEnd(e));
  }

  get look(): { dYaw: number; dPitch: number } {
    const l = { ...this.lookDelta };
    this.lookDelta = { dYaw: 0, dPitch: 0 };
    return l;
  }

  setVisible(v: boolean): void {
    this.base.style.display = v ? "block" : "none";
    if (!v) this.reset();
  }

  private onTouchStart(e: TouchEvent): void {
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth / 2 && this.joyTouchId === null) {
        this.joyTouchId = t.identifier;
        e.preventDefault();
      } else if (this.lookTouchId === null) {
        this.lookTouchId = t.identifier;
        this.lookLast = { x: t.clientX, y: t.clientY };
      }
    }
  }

  private onTouchMove(e: TouchEvent): void {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joyTouchId) {
        const rect = this.base.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-1, Math.min(1, (t.clientX - cx) / 55));
        const dy = Math.max(-1, Math.min(1, (t.clientY - cy) / 55));
        this.axis.strafe = dx;
        this.axis.forward = -dy;
        this.stick.style.left = `${35 + dx * 35}px`;
        this.stick.style.top = `${35 + dy * 35}px`;
        e.preventDefault();
      } else if (t.identifier === this.lookTouchId) {
        this.lookDelta.dYaw -= (t.clientX - this.lookLast.x) * 0.005;
        this.lookDelta.dPitch -= (t.clientY - this.lookLast.y) * 0.005;
        this.lookLast = { x: t.clientX, y: t.clientY };
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joyTouchId) this.resetJoystick();
      if (t.identifier === this.lookTouchId) this.lookTouchId = null;
    }
  }

  private resetJoystick(): void {
    this.joyTouchId = null;
    this.axis.forward = 0;
    this.axis.strafe = 0;
    this.stick.style.left = "35px";
    this.stick.style.top = "35px";
  }

  private reset(): void {
    this.resetJoystick();
    this.lookTouchId = null;
  }
}
```

- [ ] **Step 2: Integrate into `WalkMode`**

Modify `walk.ts`: constructor takes optional `touch?: TouchInput`; `enable()`/`disable()` call `touch.setVisible(isTouchDevice)`; in `update()`:

```ts
// merge touch axis into the keyboard result
const kb = moveVector(this.keys, this.yaw, 2.0, dt);
let dx = kb.dx;
let dz = kb.dz;
if (this.touch) {
  const t = this.touch.axis;
  const dist = 2.0 * dt;
  dx +=
    (-t.forward * Math.sin(this.yaw) + t.strafe * Math.cos(this.yaw)) * dist;
  dz +=
    (-t.forward * Math.cos(this.yaw) - t.strafe * Math.sin(this.yaw)) * dist;
  const look = this.touch.look;
  this.yaw += look.dYaw;
  this.pitch = THREE.MathUtils.clamp(this.pitch + look.dPitch, -1.4, 1.4);
}
```

In `main.ts`: `const touch = new TouchInput(document.body);` and pass it to `WalkMode`.

- [ ] **Step 3: Run existing tests** (guard against regressions in `moveVector` usage)

Run: `npm test -w @spaces/viewer`
Expected: PASS.

- [ ] **Step 4: Manual verification checklist (iPhone via LAN)**

- [ ] joystick appears only in walk mode; left thumb walks, right-half drag looks around
- [ ] both at once works (walk while looking)
- [ ] no page scroll/bounce while using controls

- [ ] **Step 5: Commit**

```bash
git add packages/viewer
git commit -m "feat: touch joystick and drag-look for mobile walk mode"
```

### Task 18: `spaces publish` — one command from job to viewable tour

**Files:**

- Create: `packages/pipeline/src/stages/publish.ts`, `packages/pipeline/test/publish.test.ts`
- Modify: `packages/pipeline/src/cli.ts`

**Interfaces:**

- Consumes: scene package (Task 9), CLI (Task 10)
- Produces:

  ```ts
  publishScene(job: JobPaths, viewerScenesDir: string): Promise<string>  // copies scene/* to <viewerScenesDir>/<name>/, returns the viewer URL path "?scene=<name>"
  ```

  CLI: `spaces publish --name <job> [--jobs-root ./jobs] [--viewer packages/viewer/public/scenes]`

- [ ] **Step 1: Write failing test**

`packages/pipeline/test/publish.test.ts`:

```ts
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createJob } from "../src/job.js";
import { publishScene } from "../src/stages/publish.js";

describe("publishScene", () => {
  it("copies the scene package into the viewer scenes dir", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
    const video = join(videoDir, "room.mp4");
    await writeFile(video, "fake");
    const job = await createJob(jobsRoot, "kitchen", video);
    await writeFile(join(job.sceneDir, "splats.spz"), "spz");
    await writeFile(
      join(job.sceneDir, "metadata.json"),
      JSON.stringify({ name: "kitchen" }),
    );

    const scenesDir = await mkdtemp(join(tmpdir(), "scenes-"));
    const urlPath = await publishScene(job, scenesDir);
    expect(urlPath).toBe("?scene=kitchen");
    expect(
      await readFile(join(scenesDir, "kitchen", "splats.spz"), "utf8"),
    ).toBe("spz");
    expect(
      await readFile(join(scenesDir, "kitchen", "metadata.json"), "utf8"),
    ).toContain("kitchen");
  });

  it("fails plainly when the scene package is missing", async () => {
    const jobsRoot = await mkdtemp(join(tmpdir(), "jobs-"));
    const videoDir = await mkdtemp(join(tmpdir(), "vid-"));
    const video = join(videoDir, "room.mp4");
    await writeFile(video, "fake");
    const job = await createJob(jobsRoot, "empty", video);
    const scenesDir = await mkdtemp(join(tmpdir(), "scenes-"));
    await expect(publishScene(job, scenesDir)).rejects.toThrow(
      /no scene package/i,
    );
  });
});
```

- [ ] **Step 2: Run test, verify it fails**

Run: `npm test -w @spaces/pipeline`
Expected: FAIL — cannot resolve `../src/stages/publish.js`.

- [ ] **Step 3: Implement `src/stages/publish.ts`**

```ts
import { cp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import type { JobPaths } from "../job.js";

export async function publishScene(
  job: JobPaths,
  viewerScenesDir: string,
): Promise<string> {
  const metadataPath = join(job.sceneDir, "metadata.json");
  if (
    !existsSync(metadataPath) ||
    !existsSync(join(job.sceneDir, "splats.spz"))
  ) {
    throw new Error(
      `No scene package in ${job.sceneDir} — run 'spaces build' first.`,
    );
  }
  const name = basename(job.root);
  await cp(job.sceneDir, join(viewerScenesDir, name), { recursive: true });
  return `?scene=${name}`;
}
```

- [ ] **Step 4: Add the CLI command to `src/cli.ts`**

```ts
import { jobPaths } from "./job.js";
import { publishScene } from "./stages/publish.js";

program
  .command("publish")
  .requiredOption("--name <name>", "job name to publish")
  .option("--jobs-root <dir>", "where job workspaces live", "./jobs")
  .option(
    "--viewer <dir>",
    "viewer scenes directory",
    "packages/viewer/public/scenes",
  )
  .action(async (opts: { name: string; jobsRoot: string; viewer: string }) => {
    try {
      const urlPath = await publishScene(
        jobPaths(resolve(opts.jobsRoot), opts.name),
        resolve(opts.viewer),
      );
      console.log(
        `Published. Start the viewer (npm run dev -w @spaces/viewer) and open /${urlPath}`,
      );
    } catch (err) {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    }
  });
```

- [ ] **Step 5: Run tests, verify pass**

Run: `npm test -w @spaces/pipeline`
Expected: PASS.

- [ ] **Step 6: Full POC walkthrough (Milestone 2 exit gate)**

```bash
npm run dev -w @spaces/pipeline -- publish --name spikeroom
npm run dev -w @spaces/viewer
```

Open `http://localhost:5173/?scene=spikeroom` → orbit the room → switch to Walk → walk through it. On the iPhone too. **This is the POC finish line from the spec.**

- [ ] **Step 7: Update README status (design phase → working POC), commit**

```bash
git add packages/pipeline README.md
git commit -m "feat: spaces publish command — video to walkable browser tour complete"
```

---

## Self-review notes (done at plan-writing time)

- **Spec coverage:** spec §1 architecture → Tasks 3, 9, 13 (scene-package contract); §2 pipeline stages → Tasks 4–10; §2 resumability/error rules → Tasks 4, 5, 10; §3 viewer → Tasks 12–17; §3 deployment/share → Task 18 (static hosting beyond localhost is Milestone 3, out of this plan per spec roadmap); §4 Milestone 0 → Tasks 1–2; §5 testing rules → unit tests with mocked subprocesses throughout, manual checklists for the viewer.
- **Known uncertainty, by design:** exact Brush CLI flag names (Task 1 records them; Task 8 isolates them in one args array) and the Spark constructor API (Task 14 isolates it in `SparkSplatRenderer`; Task 12 may swap the library entirely). Both are contained behind interfaces so no other task changes.
- **Type consistency check:** `JobPaths`/`Manifest` (Task 4) used by 5–11, 18; `PoseResult` (7) consumed by 8, 10; `TrainResult` (8) consumed by 9, 10; `SceneMetadata` (9) mirrored in viewer (13) deliberately as a JSON contract, not shared code.

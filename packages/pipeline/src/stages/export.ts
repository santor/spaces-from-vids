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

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

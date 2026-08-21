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

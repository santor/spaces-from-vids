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

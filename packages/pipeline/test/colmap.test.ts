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

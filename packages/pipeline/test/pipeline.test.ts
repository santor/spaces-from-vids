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

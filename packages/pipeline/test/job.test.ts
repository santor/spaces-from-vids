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

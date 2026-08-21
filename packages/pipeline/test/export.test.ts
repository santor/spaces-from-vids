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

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

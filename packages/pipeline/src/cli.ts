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

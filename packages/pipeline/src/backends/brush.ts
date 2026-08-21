import { stat, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import type { JobPaths } from "../job.js";
import { runTool } from "../run-tool.js";
import type { PoseResult } from "./pose.js";
import type { TrainBackend, TrainResult } from "./train.js";

export class BrushTrainBackend implements TrainBackend {
  readonly name = "brush-local";
  constructor(
    private readonly opts: { totalSteps?: number } = {},
    private readonly run: typeof runTool = runTool,
  ) {}

  async train(job: JobPaths, _poses: PoseResult): Promise<TrainResult> {
    // Brush expects a COLMAP-layout dataset: dataset/{images,sparse}
    await rm(join(job.datasetDir, "images"), { force: true });
    await rm(join(job.datasetDir, "sparse"), { force: true });
    await symlink(job.framesDir, join(job.datasetDir, "images"), "dir");
    await symlink(
      join(job.colmapDir, "sparse"),
      join(job.datasetDir, "sparse"),
      "dir",
    );

    // Flag names verified in docs/spike-notes.md (Task 1). Adjust here if the spike found different ones.
    const args = [
      job.datasetDir,
      "--total-steps",
      String(this.opts.totalSteps ?? 18000),
      "--export-path",
      job.splatsDir,
      "--export-name",
      "export.ply",
    ];
    await this.run("brush", args, { logPath: join(job.logsDir, "brush.log") });

    const plyPath = join(job.splatsDir, "export.ply");
    const size = await stat(plyPath)
      .then((s) => s.size)
      .catch(() => 0);
    if (size < 1024 * 1024) {
      throw new Error(
        `Brush did not produce a usable splat file (${plyPath} is ${size} bytes). ` +
          `Training likely failed — see ${join(job.logsDir, "brush.log")}`,
      );
    }
    return { plyPath };
  }
}

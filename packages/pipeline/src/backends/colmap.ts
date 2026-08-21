import { mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { JobPaths } from "../job.js";
import { runTool } from "../run-tool.js";
import type { PoseBackend, PoseResult } from "./pose.js";

export class ColmapPoseBackend implements PoseBackend {
  readonly name = "colmap";
  constructor(private readonly run: typeof runTool = runTool) {}

  async estimatePoses(job: JobPaths): Promise<PoseResult> {
    const db = join(job.colmapDir, "colmap.db");
    const sparse = join(job.colmapDir, "sparse");
    const logPath = join(job.logsDir, "colmap.log");
    await mkdir(sparse, { recursive: true });

    await this.run(
      "colmap",
      [
        "feature_extractor",
        "--database_path",
        db,
        "--image_path",
        job.framesDir,
        "--ImageReader.camera_model",
        "OPENCV",
        "--ImageReader.single_camera",
        "1",
      ],
      { logPath },
    );
    await this.run("colmap", ["sequential_matcher", "--database_path", db], {
      logPath,
    });
    await this.run(
      "colmap",
      [
        "mapper",
        "--database_path",
        db,
        "--image_path",
        job.framesDir,
        "--output_path",
        sparse,
      ],
      { logPath },
    );

    const modelIndices = existsSync(sparse)
      ? (await readdir(sparse))
          .filter((name) => /^\d+$/.test(name))
          .map((name) => Number(name))
          .sort((a, b) => a - b)
      : [];

    if (modelIndices.length === 0) {
      throw new Error(
        `COLMAP could not build a 3D model from these frames (no ${join(sparse, "0")}). ` +
          `This usually means too little overlap between frames — film slower with more overlap. Log: ${logPath}`,
      );
    }

    let modelDir = "";
    let registeredImages = -1;
    for (const index of modelIndices) {
      const candidateDir = join(sparse, String(index));

      await this.run(
        "colmap",
        [
          "model_converter",
          "--input_path",
          candidateDir,
          "--output_path",
          candidateDir,
          "--output_type",
          "TXT",
        ],
        { logPath },
      );

      const imagesTxt = await readFile(
        join(candidateDir, "images.txt"),
        "utf8",
      );
      const dataLines = imagesTxt
        .split("\n")
        .filter((l) => l.trim() !== "" && !l.startsWith("#"));
      const candidateRegistered = Math.floor(dataLines.length / 2);

      if (candidateRegistered > registeredImages) {
        registeredImages = candidateRegistered;
        modelDir = candidateDir;
      }
    }

    const totalImages = (await readdir(job.framesDir)).filter((f) =>
      f.endsWith(".jpg"),
    ).length;

    if (registeredImages / totalImages < 0.6) {
      throw new Error(
        `COLMAP registered only ${registeredImages} of ${totalImages} frames (<60%). ` +
          `The reconstruction would be unreliable — refilm with slower movement and more overlap. Log: ${logPath}`,
      );
    }
    return { modelDir, registeredImages, totalImages };
  }
}

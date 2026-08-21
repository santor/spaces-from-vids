import type { JobPaths } from "../job.js";
import type { PoseResult } from "./pose.js";

export interface TrainResult {
  plyPath: string;
}

export interface TrainBackend {
  readonly name: string;
  train(job: JobPaths, poses: PoseResult): Promise<TrainResult>;
}

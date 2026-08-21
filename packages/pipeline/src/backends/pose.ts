import type { JobPaths } from "../job.js";

export interface PoseResult {
  modelDir: string;
  registeredImages: number;
  totalImages: number;
}

export interface PoseBackend {
  readonly name: string;
  estimatePoses(job: JobPaths): Promise<PoseResult>;
}

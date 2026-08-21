import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type StageName = "frames" | "poses" | "train" | "export";
export interface StageStatus {
  status: "pending" | "done" | "failed";
  completedAt?: string;
  error?: string;
}
export interface Manifest {
  name: string;
  video: string;
  createdAt: string;
  stages: Record<StageName, StageStatus>;
}
export interface JobPaths {
  root: string;
  videoPath: string;
  framesDir: string;
  colmapDir: string;
  datasetDir: string;
  splatsDir: string;
  sceneDir: string;
  logsDir: string;
  manifestPath: string;
}

const STAGES: StageName[] = ["frames", "poses", "train", "export"];

export function jobPaths(jobsRoot: string, name: string): JobPaths {
  const root = join(jobsRoot, name);
  return {
    root,
    videoPath: join(root, "input.mp4"),
    framesDir: join(root, "frames"),
    colmapDir: join(root, "colmap"),
    datasetDir: join(root, "dataset"),
    splatsDir: join(root, "splats"),
    sceneDir: join(root, "scene"),
    logsDir: join(root, "logs"),
    manifestPath: join(root, "manifest.json"),
  };
}

export async function createJob(
  jobsRoot: string,
  name: string,
  videoPath: string,
): Promise<JobPaths> {
  const paths = jobPaths(jobsRoot, name);
  for (const dir of [
    paths.root,
    paths.framesDir,
    paths.colmapDir,
    paths.datasetDir,
    paths.splatsDir,
    paths.sceneDir,
    paths.logsDir,
  ]) {
    await mkdir(dir, { recursive: true });
  }
  if (!existsSync(paths.manifestPath)) {
    await copyFile(videoPath, paths.videoPath);
    const manifest: Manifest = {
      name,
      video: videoPath,
      createdAt: new Date().toISOString(),
      stages: Object.fromEntries(
        STAGES.map((s) => [s, { status: "pending" }]),
      ) as Manifest["stages"],
    };
    await saveManifest(paths, manifest);
  }
  return paths;
}

export async function loadManifest(paths: JobPaths): Promise<Manifest> {
  return JSON.parse(await readFile(paths.manifestPath, "utf8")) as Manifest;
}

export async function saveManifest(
  paths: JobPaths,
  m: Manifest,
): Promise<void> {
  await writeFile(paths.manifestPath, JSON.stringify(m, null, 2));
}

export async function markStage(
  paths: JobPaths,
  stage: StageName,
  status: StageStatus,
): Promise<void> {
  const m = await loadManifest(paths);
  m.stages[stage] = status;
  await saveManifest(paths, m);
}

export function isStageDone(m: Manifest, stage: StageName): boolean {
  return m.stages[stage].status === "done";
}

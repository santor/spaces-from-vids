import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";

export class ToolError extends Error {
  constructor(
    message: string,
    public readonly logPath: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

export async function runTool(
  cmd: string,
  args: string[],
  opts: { cwd?: string; logPath: string },
): Promise<void> {
  const log = createWriteStream(opts.logPath, { flags: "a" });
  log.write(`$ ${cmd} ${args.join(" ")}\n`);
  const code = await new Promise<number>((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on("error", reject);
    child.on("close", (c) => resolve(c ?? -1));
  }).catch(async (err: Error) => {
    log.end();
    throw new ToolError(
      `${cmd} could not be started: ${err.message}`,
      opts.logPath,
    );
  });
  await new Promise((r) => log.end(r));
  if (code !== 0) {
    const tail = (await readFile(opts.logPath, "utf8"))
      .split("\n")
      .slice(-20)
      .join("\n");
    throw new ToolError(
      `${cmd} failed with exit code ${code}. Last log lines (full log: ${opts.logPath}):\n${tail}`,
      opts.logPath,
    );
  }
}

import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ToolError, runTool } from "../src/run-tool.js";

describe("runTool", () => {
  it("captures stdout to the log file on success", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    const logPath = join(dir, "ok.log");
    await runTool("node", ["-e", "console.log('hello tool')"], { logPath });
    expect(await readFile(logPath, "utf8")).toContain("hello tool");
  });

  it("throws ToolError with log tail on failure", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    const logPath = join(dir, "fail.log");
    await expect(
      runTool("node", ["-e", "console.error('boom reason'); process.exit(3)"], {
        logPath,
      }),
    ).rejects.toSatisfy((e: unknown) => {
      const err = e as ToolError;
      return (
        err instanceof ToolError &&
        err.message.includes("boom reason") &&
        err.logPath === logPath
      );
    });
  });

  it("throws ToolError when the binary does not exist", async () => {
    const dir = await mkdtemp(join(tmpdir(), "log-"));
    await expect(
      runTool("definitely-not-a-real-binary-xyz", [], {
        logPath: join(dir, "x.log"),
      }),
    ).rejects.toBeInstanceOf(ToolError);
  });
});

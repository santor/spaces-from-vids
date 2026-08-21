import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { blurScore } from "../src/blur.js";

async function checkerboard(path: string, blurSigma?: number): Promise<string> {
  // 8px checkerboard = lots of edges = sharp; gaussian blur destroys them
  const tile = Buffer.from(
    `<svg width="256" height="256"><defs><pattern id="p" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="black"/><rect x="8" y="8" width="8" height="8" fill="black"/><rect x="8" width="8" height="8" fill="white"/><rect y="8" width="8" height="8" fill="white"/></pattern></defs><rect width="256" height="256" fill="url(#p)"/></svg>`,
  );
  let img = sharp(tile);
  if (blurSigma) img = img.blur(blurSigma);
  await img.jpeg().toFile(path);
  return path;
}

describe("blurScore", () => {
  it("scores a sharp image higher than its blurred copy", async () => {
    const dir = await mkdtemp(join(tmpdir(), "blur-"));
    const sharpScore = await blurScore(
      await checkerboard(join(dir, "sharp.jpg")),
    );
    const blurryScore = await blurScore(
      await checkerboard(join(dir, "blurry.jpg"), 6),
    );
    expect(sharpScore).toBeGreaterThan(blurryScore * 2);
  });
});

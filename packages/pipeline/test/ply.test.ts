import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { plyBounds } from "../src/ply.js";

function tinyPly(points: [number, number, number][]): Buffer {
  const header = [
    "ply",
    "format binary_little_endian 1.0",
    `element vertex ${points.length}`,
    "property float x",
    "property float y",
    "property float z",
    "property float opacity",
    "end_header",
    "",
  ].join("\n");
  const body = Buffer.alloc(points.length * 4 * 4);
  points.forEach(([x, y, z], i) => {
    body.writeFloatLE(x, i * 16);
    body.writeFloatLE(y, i * 16 + 4);
    body.writeFloatLE(z, i * 16 + 8);
    body.writeFloatLE(1, i * 16 + 12);
  });
  return Buffer.concat([Buffer.from(header, "ascii"), body]);
}

describe("plyBounds", () => {
  it("computes min/max over vertex positions", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ply-"));
    const p = join(dir, "t.ply");
    await writeFile(
      p,
      tinyPly([
        [-1, 0, 2],
        [3, -2, 0],
        [0, 1, -4],
      ]),
    );
    const b = await plyBounds(p);
    expect(b.min).toEqual([-1, -2, -4]);
    expect(b.max).toEqual([3, 1, 2]);
  });
});

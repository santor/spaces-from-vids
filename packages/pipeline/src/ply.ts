import { open } from "node:fs/promises";

/** Minimal binary-little-endian PLY reader: streams vertices, returns position bounds. */
export async function plyBounds(plyPath: string): Promise<{
  min: [number, number, number];
  max: [number, number, number];
}> {
  const fh = await open(plyPath, "r");
  try {
    // Read enough for any sane header
    const headBuf = Buffer.alloc(64 * 1024);
    await fh.read(headBuf, 0, headBuf.length, 0);
    const headText = headBuf.toString("ascii");
    const endMarker = "end_header\n";
    const endIdx = headText.indexOf(endMarker);
    if (endIdx === -1)
      throw new Error(`${plyPath}: not a PLY file (no end_header)`);
    const header = headText.slice(0, endIdx);
    if (!header.includes("binary_little_endian")) {
      throw new Error(`${plyPath}: only binary_little_endian PLY is supported`);
    }
    const vertexMatch = header.match(/element vertex (\d+)/);
    if (!vertexMatch) throw new Error(`${plyPath}: no vertex element`);
    const vertexCount = Number(vertexMatch[1]);
    // Count float properties per vertex; x,y,z must be the first three
    const props = [...header.matchAll(/property (\w+) (\w+)/g)].map((m) => ({
      type: m[1],
      name: m[2],
    }));
    if (
      props[0]?.name !== "x" ||
      props[1]?.name !== "y" ||
      props[2]?.name !== "z"
    ) {
      throw new Error(`${plyPath}: expected x,y,z as first vertex properties`);
    }
    if (props.some((p) => p.type !== "float")) {
      throw new Error(`${plyPath}: non-float vertex properties not supported`);
    }
    const stride = props.length * 4;
    const dataStart = endIdx + endMarker.length;

    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const CHUNK_VERTS = 65536;
    const chunk = Buffer.alloc(CHUNK_VERTS * stride);
    let done = 0;
    let offset = dataStart;
    while (done < vertexCount) {
      const count = Math.min(CHUNK_VERTS, vertexCount - done);
      const { bytesRead } = await fh.read(chunk, 0, count * stride, offset);
      if (bytesRead < count * stride)
        throw new Error(`${plyPath}: truncated vertex data`);
      for (let i = 0; i < count; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const v = chunk.readFloatLE(i * stride + axis * 4);
          if (v < min[axis]) min[axis] = v;
          if (v > max[axis]) max[axis] = v;
        }
      }
      done += count;
      offset += count * stride;
    }
    return { min, max };
  } finally {
    await fh.close();
  }
}

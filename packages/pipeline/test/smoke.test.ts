import { describe, expect, it } from "vitest";
import { VERSION } from "../src/index.js";

describe("smoke", () => {
  it("package wires up", () => {
    expect(VERSION).toBe("0.0.1");
  });
});

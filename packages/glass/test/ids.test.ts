import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import pkg from "../package.json";
import { SPACE_LAYERS } from "../src/engine/colorSpace";
import { globalId, ID_VERSION } from "../src/internal/ids";

describe("global ids", () => {
  it("carry the package's major and minor version", () => {
    const [major, minor] = pkg.version.split(".");
    expect(ID_VERSION).toBe(`${major}_${minor}`);
    expect(globalId("glass-x")).toBe(`glass-x-v${ID_VERSION}`);
    expect(SPACE_LAYERS.toSrgb.endsWith(`-v${ID_VERSION}`)).toBe(true);
  });

  it("are never written into the stylesheets", () => {
    const dir = join(__dirname, "../src/styles");
    for (const file of readdirSync(dir)) expect(readFileSync(join(dir, file), "utf8")).not.toMatch(/url\(#/);
  });
});

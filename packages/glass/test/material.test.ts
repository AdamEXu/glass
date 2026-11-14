import { describe, expect, it } from "vitest";
import { DEFAULT_TINT_AMOUNT, materialFor, materialsVersion, subscribeMaterials } from "../src/material";

describe("materialFor", () => {
  it("has the default tint amount's tables at once", () => {
    expect(DEFAULT_TINT_AMOUNT).toBe(0.5);
    expect(materialFor("regular", "light", 0.5)?.config).toBeTruthy();
    expect(materialFor("regular", "dark", 0.5)?.config).toBeTruthy();
    expect(materialFor("clear", "dark", 0.2)).toBe(materialFor("clear", "light", 0.9));
  });

  it("loads other tint amounts' tables on first use and says when they are in", async () => {
    const before = materialsVersion();
    const arrived = new Promise<void>((resolve) => {
      const stop = subscribeMaterials(() => {
        stop();
        resolve();
      });
    });
    expect(materialFor("regular", "light", 0.25)).toBeNull();
    await arrived;
    expect(materialsVersion()).toBeGreaterThan(before);
    const blended = materialFor("regular", "light", 0.25)!;
    const low = materialFor("regular", "light", 0)!;
    const high = materialFor("regular", "light", 0.5)!;
    const size = Object.keys(blended.sizes)[0];
    const at = (m: typeof blended) => m.sizes[size].A1[0];
    expect(at(blended)).toBeCloseTo((at(low) + at(high)) / 2, 6);
  });

  it("holds dark glass past 0.5 at its 0.5 tables", () => {
    expect(materialFor("regular", "dark", 1)).toBe(materialFor("regular", "dark", 0.5));
  });
});

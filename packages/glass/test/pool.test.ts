import { describe, expect, it } from "vitest";
import { buildMaps, runJob } from "../src/engine/pool";
import { materialFor } from "../src/material";

describe("job pool without workers", () => {
  it("builds glass maps on the main thread as gray BMPs", async () => {
    const material = materialFor("regular", "light", 0.5)!;
    const { maps } = buildMaps(material, { shape: { width: 120, height: 44, radius: 22, continuous: true }, margins: { top: 8, right: 8, bottom: 8, left: 8 }, resolution: 1, tiled: true });
    const built = await maps;
    const pieces = Object.values(built.channels).flatMap((channel) => channel.pieces);
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) expect(piece.image.startsWith("data:image/bmp;base64,Qk")).toBe(true);
  });

  it("runs a warm job without a result", async () => {
    const material = materialFor("clear", "light", 0.5)!;
    const { result } = runJob("warmMaps", { shape: { width: 44, height: 44, radius: 22, continuous: false }, margins: { top: 4, right: 4, bottom: 4, left: 4 }, resolution: 1, tiled: false }, { material });
    await expect(result).resolves.toBeUndefined();
  });
});

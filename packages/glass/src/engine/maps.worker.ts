/**
 * Rasterizes glass maps off the main thread (engine/mapBuilder.ts): the maps
 * of a top bar take ~20 ms at 2x, a whole screen of new glass far more.
 * Every piece comes back as a data URL of an 8-bit gray BMP, encoded here
 * too (blob URLs cost the main thread a synchronous call to the browser
 * each; PNG encoding queued up across workers at 50-140 ms a map set, where
 * an uncompressed BMP takes well under one).
 */
import { markStockMaterial, type Material } from "../material";
import type { GrayImage, MaterialMaps } from "./maps";
import type { MapJob, MapReply } from "./mapBuilder";
import { rasterize } from "./rasterize";

const materials = new Map<number, Material>();
const scope = self as unknown as { onmessage: ((event: MessageEvent<MapJob>) => void) | null; postMessage(reply: MapReply): void };

scope.onmessage = async (event) => {
  const job = event.data;
  if (job.material) {
    if (job.stock) markStockMaterial(job.material);
    materials.set(job.materialId, job.material);
  }
  const material = materials.get(job.materialId)!;
  try {
    if (!job.id) {
      rasterize(material, job);
      scope.postMessage({ id: 0 });
      return;
    }
    const start = performance.now();
    const maps = encodeMaps(rasterize(material, job));
    scope.postMessage({ id: job.id, maps, ms: performance.now() - start });
  } catch (error) {
    scope.postMessage({ id: job.id, error: (error as Error).stack ?? String(error) });
  }
};

/** Each piece's gray image as a BMP data URL. */
function encodeMaps(maps: MaterialMaps<GrayImage>): MaterialMaps {
  const { channels, ...rest } = maps;
  const entries = Object.keys(channels).map((channel) => {
    const map = channels[channel];
    return [channel, { ...map, pieces: map.pieces.map((piece) => ({ ...piece, image: toBmp(piece.image) })) }] as const;
  });
  return { ...rest, channels: Object.fromEntries(entries) as MaterialMaps["channels"] };
}

/**
 * An image's one-byte gray plane as an 8-bit palettized BMP data
 * URL, rows top-down. Grays stay exact under Chrome's color management.
 */
const BMP_PALETTE = new Uint8Array(256 * 4);
for (let i = 0; i < 256; i += 1) {
  BMP_PALETTE[i * 4] = i;
  BMP_PALETTE[i * 4 + 1] = i;
  BMP_PALETTE[i * 4 + 2] = i;
}

function toBmp(image: GrayImage): string {
  const { width, height, data } = image;
  const stride = (width + 3) & ~3;
  const offset = 14 + 40 + 256 * 4;
  const bytes = new Uint8Array(offset + stride * height);
  const view = new DataView(bytes.buffer);
  bytes[0] = 0x42;
  bytes[1] = 0x4d;
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, offset, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, -height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 8, true);
  view.setUint32(34, stride * height, true);
  view.setUint32(46, 256, true);
  bytes.set(BMP_PALETTE, 54);
  for (let y = 0; y < height; y += 1) {
    const row = offset + y * stride;
    for (let x = 0; x < width; x += 1) bytes[row + x] = data[y * width + x];
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/bmp;base64,${btoa(binary)}`;
}

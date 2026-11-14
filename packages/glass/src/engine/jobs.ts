import type { Material } from "../material";
import { encodeSegmentedMaps, type SegmentedMapRequest, type SegmentedMaps } from "../segmented/lens";
import { encodeSliderMaps, type SliderMapRequest, type SliderMaps } from "../slider/lens";
import { encodeSwitchMaps, type SwitchMapRequest, type SwitchMaps } from "../switch/lens";
import { encodeLensMaps, type LensMaps, type LensRequest } from "../tabview/lens";
import type { MaterialMaps } from "./maps";
import { type MapRequest, rasterize } from "./rasterize";

type Handler<Input, Output> = (input: Input, material: Material | undefined) => Output | Promise<Output>;

export const JOBS = {
  maps: ((request, material) => encodeMaps(rasterize(material!, request))) as Handler<MapRequest, MaterialMaps>,
  warmMaps: ((request, material) => void rasterize(material!, request)) as Handler<MapRequest, void>,
  switchLens: ((request) => encodeSwitchMaps(request.optics)) as Handler<SwitchMapRequest, SwitchMaps>,
  sliderLens: ((request) => encodeSliderMaps(request.optics)) as Handler<SliderMapRequest, SliderMaps>,
  segmentedLens: ((request) => encodeSegmentedMaps(request)) as Handler<SegmentedMapRequest, SegmentedMaps>,
  tabLens: ((request) => encodeLensMaps(request)) as Handler<LensRequest, LensMaps>,
};

export type JobKind = keyof typeof JOBS;
export type JobInput<K extends JobKind> = Parameters<(typeof JOBS)[K]>[0];
export type JobOutput<K extends JobKind> = Awaited<ReturnType<(typeof JOBS)[K]>>;

export type JobMessage = { id: number; kind: JobKind; input: unknown; materialId: number; material?: Material };
export type JobReply = { id: number; output?: unknown; error?: string };

export const runHere = <K extends JobKind>(kind: K, input: JobInput<K>, material?: Material): Promise<JobOutput<K>> =>
  Promise.resolve().then(() => (JOBS[kind] as Handler<JobInput<K>, JobOutput<K>>)(input, material));

/**
 * Pieces come back as 8-bit gray BMP data URLs: a blob URL costs the main thread a synchronous call to the browser, and PNG
 * encoding takes 50-140 ms a map set where an uncompressed BMP takes well under one.
 */
function encodeMaps(maps: MaterialMaps<ImageData>): MaterialMaps {
  const { channels, ...rest } = maps;
  const entries = Object.keys(channels).map((channel) => {
    const map = channels[channel];
    return [channel, { ...map, pieces: map.pieces.map((piece) => ({ ...piece, image: toBmp(piece.image) })) }] as const;
  });
  return { ...rest, channels: Object.fromEntries(entries) as MaterialMaps["channels"] };
}

function toBmp(image: ImageData): string {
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
  for (let i = 0; i < 256; i += 1) {
    bytes[54 + i * 4] = i;
    bytes[54 + i * 4 + 1] = i;
    bytes[54 + i * 4 + 2] = i;
  }
  for (let y = 0; y < height; y += 1) {
    const row = offset + y * stride;
    for (let x = 0; x < width; x += 1) bytes[row + x] = data[(y * width + x) * 4];
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/bmp;base64,${btoa(binary)}`;
}

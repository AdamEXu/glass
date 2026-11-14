import type { Material } from "../material";
import { type Margins, type MemberMapRequest, type PatchRequest, rasterizeMaps, rasterizeMember, rasterizePatch, rasterizeScene, type ShapeGeometry } from "./maps";
import type { Scene } from "./scene";

export type MapRequest =
  | { shape: ShapeGeometry; margins: Margins; resolution: number; tiled: boolean }
  | { scene: Scene; layer: { width: number; height: number }; resolution: number; tints: number; detail?: number }
  | { member: MemberMapRequest; resolution: number }
  | { patch: PatchRequest; resolution: number };

export function rasterize(material: Material, request: MapRequest) {
  if ("member" in request) return rasterizeMember(material, request.member, request.resolution);
  if ("patch" in request) return rasterizePatch(material, request.patch, request.resolution);
  return "scene" in request
    ? rasterizeScene(material, request.scene, request.layer, request.resolution, request.tints, request.detail)
    : rasterizeMaps(material, request.shape, request.margins, request.resolution, request.tiled);
}

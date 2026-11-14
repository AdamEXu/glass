"use client";

import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type RefObject,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

type GlassMaterial = {
  blur: number;
  brightness: number;
  chroma: number;
  curvature: number;
  depth: number;
  fallbackBlur: number;
  radius: number;
  saturation: number;
  scale: number;
  splay: number;
};

type GlassProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  children: ReactNode;
  debugDisplacementMap?: boolean;
  debugDisplacementMapLabel?: string;
  debugDisplacementMapOffset?: number;
  material?: Partial<GlassMaterial>;
  refractionSourceRef?: RefObject<Element | null>;
  refractionTarget?: ReactNode;
  rootRef?: RefObject<HTMLDivElement | null>;
};

type FilterState = {
  height: number;
  href: string;
  id: string;
  scale: number;
  version: number;
  width: number;
};

const DEFAULT_MATERIAL: GlassMaterial = {
  blur: 1.02,
  brightness: 1.02,
  chroma: 0.38,
  curvature: 1.54,
  depth: 1.12,
  fallbackBlur: 3.6,
  radius: 999,
  saturation: 1.08,
  scale: 18,
  splay: 1,
};

// The displacement map is CPU-rasterized, so redrawing it every animation frame
// can't hold 60fps. While the box is actively resizing we render a cheap low-res
// draft each tick, then redraw once at full resolution after motion settles.
const DISPLACEMENT_FULL_RESOLUTION = 3;
const DISPLACEMENT_DRAFT_RESOLUTION = 1;
const DISPLACEMENT_SETTLE_MS = 120;
const DISPLACEMENT_ANTI_ALIAS = 1.25;

// The same (width, height, radius, material) tuples recur constantly — a command
// bar animating open/closed, a profile menu toggling between two fixed sizes — so
// generated maps are cached module-wide and shared across Glass instances. The
// cache owns every blob URL it holds and revokes on eviction; instances must never
// revoke a cached URL themselves. Only settled emits are cached: a morph emits a
// distinct map per animation frame (draft rasters or full-resolution slices),
// which would flood the LRU and evict the settled entries the cache exists to
// keep. Those transient URLs are owned and revoked by the emitting instance
// instead.
const DISPLACEMENT_CACHE_CAPACITY = 12;
const displacementCache = new Map<string, Promise<string | null>>();

function displacementCacheKey(
  width: number,
  height: number,
  radius: number,
  material: GlassMaterial,
  resolution: number,
): string {
  return `${width}:${sliceTemplateKey(height, radius, material, resolution)}`;
}

function getCachedDisplacementMap(
  key: string,
  produce: () => Promise<string | null>,
): Promise<string | null> {
  const cached = displacementCache.get(key);
  if (cached) {
    displacementCache.delete(key);
    displacementCache.set(key, cached);
    return cached;
  }

  const pending = produce();
  displacementCache.set(key, pending);

  while (displacementCache.size > DISPLACEMENT_CACHE_CAPACITY) {
    const oldestKey = displacementCache.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = displacementCache.get(oldestKey);
    displacementCache.delete(oldestKey);
    evicted?.then((href) => {
      if (href) URL.revokeObjectURL(href);
    });
  }

  return pending;
}

function isBackdropFallbackBrowser(): boolean {
  if (typeof navigator === "undefined") return false;

  const userAgent = navigator.userAgent;
  const isIOS =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isFirefox = /Firefox|FxiOS/.test(userAgent);
  const isSafari =
    /Safari/.test(userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(userAgent);

  return isIOS || isSafari || isFirefox;
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function readPixelCustomProperty(styles: CSSStyleDeclaration, name: string, fallback: number) {
  const value = Number.parseFloat(styles.getPropertyValue(name));

  return Number.isFinite(value) ? value : fallback;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function roundedRectSignedDistance(
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
  radius: number,
): number {
  const qx = Math.abs(x) - (halfWidth - radius);
  const qy = Math.abs(y) - (halfHeight - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - radius;
}

function convexSquircleProfile(distance: number, curvature: number): number {
  const t = clamp(distance);
  const exponent = 2 + curvature * 1.3;
  return Math.pow(1 - Math.pow(1 - t, exponent), 1 / exponent);
}

function convexSquircleSlope(distance: number, curvature: number): number {
  const delta = 0.001;
  const before = convexSquircleProfile(distance - delta, curvature);
  const after = convexSquircleProfile(distance + delta, curvature);
  return (after - before) / (delta * 2);
}

function refractedMagnitude(distance: number, material: GlassMaterial): number {
  const profile = convexSquircleProfile(distance, material.curvature);
  const slope = Math.min(
    convexSquircleSlope(distance, material.curvature) * material.depth,
    24,
  );
  const incidence = Math.atan(slope);
  const refracted = Math.asin(clamp(Math.sin(incidence) / 1.5, -1, 1));
  const bend = Math.tan(Math.max(0, incidence - refracted));

  return bend * (0.18 + profile * 0.82) * material.splay;
}

function makeMagnitudeProfile(material: GlassMaterial): number[] {
  const samples = 256;
  const values = Array.from({ length: samples }, (_, index) =>
    refractedMagnitude(index / (samples - 1), material),
  );
  const max = Math.max(...values, 0.0001);

  return values.map((value) => value / max);
}

function sampleMagnitude(profile: number[], distance: number): number {
  const position = clamp(distance) * (profile.length - 1);
  const beforeIndex = Math.floor(position);
  const afterIndex = Math.min(profile.length - 1, beforeIndex + 1);
  const mix = position - beforeIndex;

  return profile[beforeIndex] * (1 - mix) + profile[afterIndex] * mix;
}

function roundedRectOutwardNormal(
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
  radius: number,
): { x: number; y: number } {
  const delta = 0.5;
  const dx =
    roundedRectSignedDistance(x + delta, y, halfWidth, halfHeight, radius) -
    roundedRectSignedDistance(x - delta, y, halfWidth, halfHeight, radius);
  const dy =
    roundedRectSignedDistance(x, y + delta, halfWidth, halfHeight, radius) -
    roundedRectSignedDistance(x, y - delta, halfWidth, halfHeight, radius);
  const length = Math.hypot(dx, dy);

  if (length > 0.0001) {
    return { x: dx / length, y: dy / length };
  }

  const nx = x / Math.max(halfWidth, 1);
  const ny = y / Math.max(halfHeight, 1);
  const fallbackLength = Math.hypot(nx, ny);

  if (fallbackLength > 0.0001) {
    return { x: nx / fallbackLength, y: ny / fallbackLength };
  }

  return { x: 0, y: -1 };
}

function encodeDisplacement(value: number): number {
  return Math.round(clamp(128 + value * 127, 0, 255));
}

function rasterizeDisplacementMap(
  width: number,
  height: number,
  material: GlassMaterial,
  resolution: number,
): HTMLCanvasElement | null {
  const mapWidth = Math.max(1, Math.round(width * resolution));
  const mapHeight = Math.max(1, Math.round(height * resolution));
  const canvas = document.createElement("canvas");
  canvas.width = mapWidth;
  canvas.height = mapHeight;

  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) return null;

  const image = ctx.createImageData(mapWidth, mapHeight);
  const data = image.data;
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const radius = Math.min(material.radius, halfWidth, halfHeight);
  const antiAlias = DISPLACEMENT_ANTI_ALIAS;
  const bezelWidth = Math.max(1, Math.min(radius, Math.min(width, height) * 0.5));
  const magnitudeProfile = makeMagnitudeProfile(material);

  // The SDF uses abs(x)/abs(y), so the field is mirror-symmetric about both axes.
  // We evaluate one quadrant and write all four mirrored pixels per sample: a
  // horizontal mirror flips the x-displacement's sign, a vertical mirror flips the
  // y-displacement's sign, magnitude/chroma are unchanged. Ceil of half covers the
  // center row/column on odd dimensions, where the pixel is its own mirror.
  const halfMapWidth = Math.ceil(mapWidth / 2);
  const halfMapHeight = Math.ceil(mapHeight / 2);

  for (let y = 0; y < halfMapHeight; y += 1) {
    const mirrorY = mapHeight - 1 - y;
    for (let x = 0; x < halfMapWidth; x += 1) {
      const mirrorX = mapWidth - 1 - x;
      const px = (x + 0.5) / resolution - halfWidth;
      const py = (y + 0.5) / resolution - halfHeight;
      const sd = roundedRectSignedDistance(px, py, halfWidth, halfHeight, radius);

      const shape = 1 - smoothstep(-antiAlias, antiAlias, sd);
      const distanceInside = clamp(-sd / bezelWidth);
      const normal = roundedRectOutwardNormal(px, py, halfWidth, halfHeight, radius);
      const magnitude = sampleMagnitude(magnitudeProfile, distanceInside) * shape;
      const xDisplacement = -normal.x * magnitude;
      const yDisplacement = -normal.y * magnitude;

      const rPlus = encodeDisplacement(xDisplacement);
      const rMinus = encodeDisplacement(-xDisplacement);
      const gPlus = encodeDisplacement(yDisplacement);
      const gMinus = encodeDisplacement(-yDisplacement);
      const chroma = Math.round(clamp(128 + magnitude * material.chroma * 28, 0, 255));

      writePixel(data, (y * mapWidth + x) * 4, rPlus, gPlus, chroma);
      writePixel(data, (y * mapWidth + mirrorX) * 4, rMinus, gPlus, chroma);
      writePixel(data, (mirrorY * mapWidth + x) * 4, rPlus, gMinus, chroma);
      writePixel(data, (mirrorY * mapWidth + mirrorX) * 4, rMinus, gMinus, chroma);
    }
  }

  ctx.putImageData(image, 0, 0);
  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = mapWidth;
  blurCanvas.height = mapHeight;
  const blurCtx = blurCanvas.getContext("2d");
  if (blurCtx) {
    blurCtx.putImageData(image, 0, 0);
    ctx.clearRect(0, 0, mapWidth, mapHeight);
    ctx.filter = `blur(${resolution}px)`;
    ctx.drawImage(blurCanvas, 0, 0);
    ctx.filter = "none";
  }

  return canvas;
}

function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<string | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : null);
    }, "image/png");
  });
}

function generateDisplacementMap(
  width: number,
  height: number,
  material: GlassMaterial,
  resolution: number,
): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);

  const canvas = rasterizeDisplacementMap(width, height, material, resolution);
  return canvas ? canvasToBlobUrl(canvas) : Promise.resolve(null);
}

function writePixel(
  data: Uint8ClampedArray,
  index: number,
  red: number,
  green: number,
  blue: number,
): void {
  data[index] = red;
  data[index + 1] = green;
  data[index + 2] = blue;
  data[index + 3] = 255;
}

// H-slice: width-only morphs compose the map from a narrow cached template
// instead of re-rasterizing. Constraints that make the stretch exact:
// - Between the corner zones the SDF depends only on y — pixels there are
//   either in the top/bottom bezel (the x term drops out of the signed
//   distance) or deep enough inside that the magnitude profile saturates to
//   zero displacement. Every middle column is therefore identical.
// - The final blur is 2D, so blur-then-stretch equals rasterize-then-blur only
//   where no corner pixel bleeds into the sampled column; the corner zone
//   includes the blur radius and anti-alias margin beyond the corner radius,
//   plus a safety pixel.
// - The center column is sampled 1 map-pixel wide at the template's exact
//   horizontal midpoint with image smoothing disabled — a smoothed 1px-source
//   stretch interpolates against neighboring columns.
// Templates are keyed on everything except width, so a width-only morph always
// hits; they are canvases, not blob URLs, so eviction needs no revocation.
const SLICE_SAFETY_PX = 1;
const SLICE_TEMPLATE_CACHE_CAPACITY = 8;
const displacementTemplateCache = new Map<string, HTMLCanvasElement>();

function sliceTemplateKey(
  height: number,
  radius: number,
  material: GlassMaterial,
  resolution: number,
): string {
  return [
    height,
    radius,
    resolution,
    material.curvature,
    material.depth,
    material.splay,
    material.chroma,
  ].join(":");
}

function sliceCornerZone(radius: number, resolution: number): number {
  return Math.ceil(radius + DISPLACEMENT_ANTI_ALIAS + resolution) + SLICE_SAFETY_PX;
}

function sliceTemplateWidth(cornerZone: number): number {
  return cornerZone * 2 + 1;
}

function canSliceDisplacementMap(
  width: number,
  height: number,
  radius: number,
  material: GlassMaterial,
  resolution: number,
): boolean {
  return (
    width > sliceTemplateWidth(sliceCornerZone(radius, resolution)) &&
    displacementTemplateCache.has(sliceTemplateKey(height, radius, material, resolution))
  );
}

function getSliceTemplate(
  height: number,
  radius: number,
  material: GlassMaterial,
  resolution: number,
): HTMLCanvasElement | null {
  const key = sliceTemplateKey(height, radius, material, resolution);
  const cached = displacementTemplateCache.get(key);
  if (cached) {
    displacementTemplateCache.delete(key);
    displacementTemplateCache.set(key, cached);
    return cached;
  }

  const templateWidth = sliceTemplateWidth(sliceCornerZone(radius, resolution));
  const template = rasterizeDisplacementMap(templateWidth, height, material, resolution);
  if (!template) return null;

  displacementTemplateCache.set(key, template);
  while (displacementTemplateCache.size > SLICE_TEMPLATE_CACHE_CAPACITY) {
    const oldestKey = displacementTemplateCache.keys().next().value;
    if (oldestKey === undefined) break;
    displacementTemplateCache.delete(oldestKey);
  }

  return template;
}

function sliceDisplacementMap(
  template: HTMLCanvasElement,
  width: number,
  cornerZone: number,
  resolution: number,
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * resolution));
  canvas.height = template.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cornerMapWidth = cornerZone * resolution;
  const mapHeight = template.height;
  ctx.drawImage(template, 0, 0, cornerMapWidth, mapHeight, 0, 0, cornerMapWidth, mapHeight);
  ctx.drawImage(
    template,
    template.width - cornerMapWidth,
    0,
    cornerMapWidth,
    mapHeight,
    canvas.width - cornerMapWidth,
    0,
    cornerMapWidth,
    mapHeight,
  );

  const centerColumn = Math.floor(template.width / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    template,
    centerColumn,
    0,
    1,
    mapHeight,
    cornerMapWidth,
    0,
    canvas.width - cornerMapWidth * 2,
    mapHeight,
  );
  ctx.imageSmoothingEnabled = true;

  return canvas;
}

// All full-resolution maps route through here: targets wider than the template
// are sliced from it (and create it on first use); narrower ones — where the
// corner zones would overlap — rasterize directly.
function generateDisplacementMapViaTemplate(
  width: number,
  height: number,
  material: GlassMaterial,
  resolution: number,
): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);

  const cornerZone = sliceCornerZone(material.radius, resolution);
  if (width <= sliceTemplateWidth(cornerZone)) {
    return generateDisplacementMap(width, height, material, resolution);
  }

  const template = getSliceTemplate(height, material.radius, material, resolution);
  const canvas = template && sliceDisplacementMap(template, width, cornerZone, resolution);
  return canvas ? canvasToBlobUrl(canvas) : Promise.resolve(null);
}

// An feImage that hasn't loaded yields an empty map, which feDisplacementMap
// reads as a uniform half-scale shift — a visible jump on every filter swap.
// Decoding the image before publishing keeps the swap seamless.
function preloadDisplacementMap(href: string): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();

  const image = new Image();
  image.src = href;
  return image.decode().catch(() => {
    // A failed decode is non-fatal; the feImage will attempt its own fetch.
  });
}

export function Glass({
  children,
  className,
  debugDisplacementMap = false,
  debugDisplacementMapLabel,
  debugDisplacementMapOffset,
  material,
  refractionSourceRef,
  refractionTarget,
  rootRef: externalRootRef,
  style,
  ...rootProps
}: GlassProps) {
  const internalRootRef = useRef<HTMLDivElement | null>(null);
  const rootRef = externalRootRef ?? internalRootRef;
  const contentRef = useRef<HTMLDivElement | null>(null);
  const baseId = useId();
  const materialConfig = useMemo(
    () => ({ ...DEFAULT_MATERIAL, ...material }),
    [material],
  );
  const filterBaseId = useMemo(
    () => `glass-${baseId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    [baseId],
  );
  const [filter, setFilter] = useState<FilterState | null>(null);
  const [backdropFallback, setBackdropFallback] = useState<boolean | null>(null);
  const useBackdropFallback = backdropFallback === true;
  const canGenerateDisplacementMap = backdropFallback === false;
  const versionRef = useRef(0);
  // Uncached blob URLs (drafts and mid-morph sliced maps) this instance has
  // published. Revocation happens
  // only after a replacement has committed — revoking earlier (e.g. in effect
  // cleanup, which runs on every material change) kills the URL while the DOM's
  // feImage still references it and the glass flickers.
  const ownedDraftHrefsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setBackdropFallback(isBackdropFallbackBrowser());
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const owned = ownedDraftHrefsRef.current;
    owned.forEach((href) => {
      if (href !== filter?.href) {
        URL.revokeObjectURL(href);
        owned.delete(href);
      }
    });
  }, [filter]);

  useEffect(() => {
    const owned = ownedDraftHrefsRef.current;

    return () => {
      owned.forEach((href) => URL.revokeObjectURL(href));
      owned.clear();
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const content = contentRef.current;
    if (!root || !content) return;

    let frame = 0;
    let lastKey = "";
    let hasGenerated = false;
    let settleTimer = 0;

    const emitDisplacementMap = (
      width: number,
      height: number,
      radius: number,
      resolution: number,
      { cacheable }: { cacheable: boolean },
    ) => {
      const rasterMaterial = { ...materialConfig, radius };
      const isFullResolution = resolution === DISPLACEMENT_FULL_RESOLUTION;

      versionRef.current += 1;
      const generation = versionRef.current;

      // Even when the URL cache hits below (skipping produce), a full-resolution
      // emit guarantees a slice template exists, so the next width-only morph
      // can slice from its first frame.
      if (isFullResolution) {
        getSliceTemplate(height, radius, rasterMaterial, resolution);
      }

      // A hit resolves without touching the canvas; either way the version bump
      // above already gives the feImage a fresh id, matching prior behavior.
      const produceMap = isFullResolution
        ? () => generateDisplacementMapViaTemplate(width, height, rasterMaterial, resolution)
        : () => generateDisplacementMap(width, height, rasterMaterial, resolution);
      const mapPromise = cacheable
        ? getCachedDisplacementMap(
            displacementCacheKey(width, height, radius, rasterMaterial, resolution),
            produceMap,
          )
        : produceMap();

      mapPromise.then(async (href) => {
        if (!href) return;
        const discardStaleTransient = () => {
          // Never published, so this instance is the only owner; cached URLs
          // belong to the module cache and are left alone.
          if (!cacheable) URL.revokeObjectURL(href);
        };
        // A slower generation must never clobber a newer one.
        if (generation !== versionRef.current) {
          discardStaleTransient();
          return;
        }
        await preloadDisplacementMap(href);
        if (generation !== versionRef.current) {
          discardStaleTransient();
          return;
        }
        if (!cacheable) ownedDraftHrefsRef.current.add(href);
        setFilter({
          height,
          href,
          id: `${filterBaseId}-${generation}`,
          scale: materialConfig.scale,
          version: generation,
          width,
        });
      });
    };

    const update = () => {
      frame = 0;

      const parentWidth = root.parentElement?.clientWidth ?? window.innerWidth;
      const isMobile = window.matchMedia("(max-width: 760px)").matches;
      const measurementTarget = root.querySelector<HTMLElement>("[data-glass-measure]");
      const contentWidth = Math.ceil(
        measurementTarget?.scrollWidth ?? content.scrollWidth,
      );
      const rootStyles = window.getComputedStyle(root);
      const minClosedWidth = readPixelCustomProperty(
        rootStyles,
        "--glass-min-closed-width",
        300,
      );
      const widthPadding = readPixelCustomProperty(rootStyles, "--glass-width-padding", 64);
      const closedWidth = Math.max(minClosedWidth, contentWidth + widthPadding);
      const availableWidth = Math.max(closedWidth, parentWidth - 32);
      const openWidth = isMobile
        ? availableWidth
        : Math.max(closedWidth, Math.min(parentWidth * 0.8, 800, availableWidth));

      root.style.setProperty("--glass-closed-width", `${closedWidth}px`);
      root.style.setProperty("--glass-open-width", `${Math.floor(openWidth)}px`);

      const source = refractionSourceRef?.current;
      if (source) {
        const rootRect = root.getBoundingClientRect();
        const sourceRect = source.getBoundingClientRect();
        root.style.setProperty("--glass-sample-left", `${sourceRect.left - rootRect.left}px`);
        root.style.setProperty("--glass-sample-top", `${sourceRect.top - rootRect.top}px`);
        if (source instanceof HTMLElement) {
          root.style.setProperty("--glass-sample-width", `${source.offsetWidth}px`);
        }
      }

      if (!canGenerateDisplacementMap) {
        lastKey = "";
        return;
      }

      const width = Math.max(1, Math.round(root.offsetWidth));
      const height = Math.max(1, Math.round(root.offsetHeight));
      const radius = Math.min(materialConfig.radius, height / 2);
      const key = [
        width,
        height,
        radius,
        materialConfig.scale,
        materialConfig.depth,
        materialConfig.curvature,
        materialConfig.splay,
      ].join(":");

      if (key === lastKey) return;
      lastKey = key;

      // First paint renders full resolution. During motion, a width-only change
      // whose slice template is cached composes a full-resolution map cheaply
      // enough to emit every frame; anything else renders a cheap draft. Either
      // way a settled full-resolution pass — the only emit that enters the keyed
      // URL cache — is scheduled for once motion stops.
      if (!hasGenerated) {
        emitDisplacementMap(width, height, radius, DISPLACEMENT_FULL_RESOLUTION, {
          cacheable: true,
        });
      } else if (
        canSliceDisplacementMap(width, height, radius, materialConfig, DISPLACEMENT_FULL_RESOLUTION)
      ) {
        emitDisplacementMap(width, height, radius, DISPLACEMENT_FULL_RESOLUTION, {
          cacheable: false,
        });
      } else {
        emitDisplacementMap(width, height, radius, DISPLACEMENT_DRAFT_RESOLUTION, {
          cacheable: false,
        });
      }
      hasGenerated = true;

      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        emitDisplacementMap(width, height, radius, DISPLACEMENT_FULL_RESOLUTION, {
          cacheable: true,
        });
      }, DISPLACEMENT_SETTLE_MS);
    };

    const requestUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    const observer = new ResizeObserver(requestUpdate);
    observer.observe(root);
    observer.observe(content);
    if (root.parentElement) observer.observe(root.parentElement);
    if (refractionSourceRef?.current) observer.observe(refractionSourceRef.current);

    const scrollParents: HTMLElement[] = [];
    let parent = refractionSourceRef?.current?.parentElement ?? null;
    while (parent && parent !== document.body) {
      const overflow = getComputedStyle(parent).overflow + getComputedStyle(parent).overflowY;
      if (/(auto|scroll|overlay)/.test(overflow)) {
        scrollParents.push(parent);
        parent.addEventListener("scroll", requestUpdate, { passive: true });
      }
      parent = parent.parentElement;
    }

    requestUpdate();
    window.addEventListener("resize", requestUpdate);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      if (settleTimer) window.clearTimeout(settleTimer);
      observer.disconnect();
      window.removeEventListener("resize", requestUpdate);
      scrollParents.forEach((scrollParent) => {
        scrollParent.removeEventListener("scroll", requestUpdate);
      });
    };
  }, [canGenerateDisplacementMap, filterBaseId, materialConfig, refractionSourceRef, rootRef]);

  const fallbackFilter = [
    materialConfig.blur > 0 ? `blur(${materialConfig.blur}px)` : null,
    `saturate(${materialConfig.saturation})`,
    `brightness(${materialConfig.brightness})`,
  ]
    .filter(Boolean)
    .join(" ");
  const filterValue = filter
    ? `url(#${filter.id}) ${fallbackFilter}`
    : fallbackFilter;
  const fallbackBackdropFilter = [
    `blur(${materialConfig.fallbackBlur}px)`,
    `saturate(${Math.max(materialConfig.saturation, 1.26)})`,
    `brightness(${Math.max(materialConfig.brightness, 1.06)})`,
  ].join(" ");
  const activeBackdropFilter = useBackdropFallback ? fallbackBackdropFilter : filterValue;
  const useSampleRefraction = Boolean(refractionTarget) && !useBackdropFallback;
  const backdropStyle: CSSProperties | undefined = useSampleRefraction
    ? undefined
    : {
        WebkitBackdropFilter: activeBackdropFilter,
        backdropFilter: activeBackdropFilter,
      };

  const targetFilterValue = [filter ? `url(#${filter.id})` : null, fallbackFilter]
    .filter(Boolean)
    .join(" ");
  const targetStyle = useSampleRefraction && targetFilterValue
    ? ({
        "--glass-target-filter": targetFilterValue,
        WebkitFilter: targetFilterValue,
        filter: targetFilterValue,
      } as CSSProperties)
    : undefined;

  return (
    <>
      <div
        className={`glass-material${className ? ` ${className}` : ""}`}
        data-glass-fallback={useBackdropFallback ? "true" : undefined}
        ref={rootRef}
        style={style}
        {...rootProps}
      >
        {filter ? (
          <svg
            aria-hidden="true"
            className="glass-material__defs"
            focusable="false"
            height="0"
            width="0"
          >
            <filter
              id={filter.id}
              colorInterpolationFilters="sRGB"
              x="0"
              y="0"
              width={filter.width}
              height={filter.height}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
            >
              <feImage
                href={filter.href}
                result="glass-map"
                x="0"
                y="0"
                width={filter.width}
                height={filter.height}
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="glass-map"
                result="glass-refracted"
                scale={filter.scale}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feColorMatrix
                in="glass-refracted"
                type="saturate"
                values="1.08"
              />
            </filter>
          </svg>
        ) : null}
        <span className="glass-material__refract" style={backdropStyle} aria-hidden="true" />
        {refractionTarget ? (
          <div className="glass-material__sample" style={targetStyle} aria-hidden="true">
            <div className="glass-material__sample-content">{refractionTarget}</div>
          </div>
        ) : null}
        <span className="glass-material__fill" aria-hidden="true" />
        <span className="glass-material__edge" aria-hidden="true" />
        <span className="glass-material__glint" aria-hidden="true" />
        <div className="glass-material__content" ref={contentRef}>
          {children}
        </div>
      </div>
      {debugDisplacementMap && filter ? (
        <div
          className="glass-material-debug-map"
          aria-hidden="true"
          style={
            debugDisplacementMapOffset === undefined
              ? undefined
              : ({ "--glass-debug-offset": `${debugDisplacementMapOffset}px` } as CSSProperties)
          }
        >
          <div className="glass-material-debug-map__label">
            {debugDisplacementMapLabel ? `${debugDisplacementMapLabel} · ` : ""}
            displacement map {filter.width} x {filter.height} · scale {filter.scale}
          </div>
          <div
            className="glass-material-debug-map__image"
            style={{ backgroundImage: `url("${filter.href}")` }}
          />
        </div>
      ) : null}
    </>
  );
}

// Renders a scene frame by frame on a virtual clock (clock.js) and encodes it.
//
//   node render/render.mjs SCENE [--out DIR] [--from N] [--to N] [--keep 0,60,120 | --frames] [--master prores|hevc|none]
//                                [--no-preview] [--headed] [--no-build] [--magnify M] [--trace CSS_SELECTOR]
//
// The frame is 3840x2160: a 1920/M x 1080/M viewport at device scale 2M, M being the scene's `magnify` unless given; a scene's
// `viewport` (unless --magnify is given) sets any viewport and scale instead.
// Headless by default: headed Chrome captures at the display's own scale and can't go past it. Frame numbers are the scene's own (after its preroll). Output: DIR/master.mov (ProRes 422 HQ) or master.mp4 (HEVC 10-bit),
// DIR/preview.mp4 (H.264, 1080p), DIR/hashes.txt (sha256 of every frame's PNG), DIR/frames/NNNN.png for kept frames.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const has = (name) => (args.includes(name) ? (args.splice(args.indexOf(name), 1), true) : false);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);

const allFrames = has("--frames");
const headless = !has("--headed");
const skipBuild = has("--no-build");
const noPreview = has("--no-preview");
const softwareRaster = has("--software-raster");
const traceSelectors = flag("--trace", null);
const keep = new Set((flag("--keep", "") || "").split(",").filter(Boolean).map(Number));
const master = flag("--master", "prores");
const magnifyArg = flag("--magnify", null);
const fps = Number(flag("--fps", "60"));
const fromArg = flag("--from", null);
const toArg = flag("--to", null);
const ffmpegBin = flag("--ffmpeg", existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg");
const sceneName = args.find((a) => !a.startsWith("--")) ?? "switch-slider";
const out = resolve(flag("--out", join(root, "out", sceneName)));
mkdirSync(join(out, "frames"), { recursive: true });

if (!skipBuild) {
  const { build } = await import("vite");
  await build({ root, logLevel: "warn", mode: "production" });
}

const dist = join(root, "dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/?scene=${encodeURIComponent(sceneName)}&nowarm&fps=${fps}`;

const browser = await chromium.launch({
  channel: "chrome",
  headless,
  args: [
    "--hide-scrollbars",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    ...(softwareRaster ? ["--disable-gpu-rasterization"] : []),
    ...(headless ? [] : ["--window-position=-4000,-4000"]),
  ],
});
const probe = await browser.newPage();
await probe.goto(url, { waitUntil: "load" });
await probe.waitForFunction(() => !!window.__promoScene);
const declared = await probe.evaluate(() => ({ magnify: window.__promoScene.magnify ?? 1, viewport: window.__promoScene.viewport ?? null }));
await probe.close();
const magnify = Number(magnifyArg ?? declared.magnify);
const viewport = magnifyArg === null && declared.viewport ? declared.viewport : { width: 1920 / magnify, height: 1080 / magnify, scale: 2 * magnify };
const { width, height } = viewport;
const dsf = viewport.scale;
if (!headless && dsf !== 2) throw new Error("--headed only renders at device scale 2 (the display's own): pass --magnify 1");
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf });
const page = await context.newPage();
page.on("pageerror", (e) => console.error("pageerror:", e.message));
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && console.error(`console.${m.type()}:`, m.text()));
await page.addInitScript({ content: readFileSync(join(root, "render", "clock.js"), "utf8") });
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => !!window.__promoScene && !!window.__clock);
await page.evaluate(() => document.fonts.ready.then(() => undefined));
const scene = await page.evaluate(() => ({ preroll: window.__promoScene.preroll, frames: window.__promoScene.frames }));
const from = fromArg === null ? 0 : Number(fromArg);
const to = toArg === null ? scene.frames - 1 : Number(toArg);

const cdp = await context.newCDPSession(page);
// Headless measures the clip in CSS px and scales it by `scale`; headed already captures device pixels.
const clip = { x: 0, y: 0, width, height, scale: headless ? dsf : 1 };
const shoot = async () => {
  const png = Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, optimizeForSpeed: true, clip })).data, "base64");
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (size[0] !== width * dsf || size[1] !== height * dsf) throw new Error(`captured ${size.join("x")}, expected ${width * dsf}x${height * dsf}`);
  return png;
};
// A frame is taken once two captures in a row agree: a map image decoding, a tile rasterizing, can still land after the step.
let unstable = 0;
const capture = async () => {
  let png = await shoot();
  for (let tries = 0; tries < 6; tries++) {
    const again = await shoot();
    if (again.equals(png)) return png;
    png = again;
  }
  unstable++;
  return png;
};

const masterPath = join(out, master === "hevc" ? "master.mp4" : "master.mov");
const bt709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"];
const encoders = {
  prores: ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv422p10le", "-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", ...bt709, "-color_range", "tv"],
  hevc: ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p10le", "-c:v", "libx265", "-preset", "slow", "-crf", "12", "-tag:v", "hvc1", ...bt709, "-color_range", "tv"],
};
let ffmpeg = null;
if (master !== "none") {
  ffmpeg = spawn(ffmpegBin, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-", ...encoders[master], masterPath], { stdio: ["pipe", "inherit", "inherit"] });
}
const write = (buffer) => new Promise((ok) => (ffmpeg.stdin.write(buffer) ? ok() : ffmpeg.stdin.once("drain", ok)));

const hashes = [];
const trace = [];
const started = Date.now();
let captureMs = 0;
let captured = 0;
let unsettled = 0;
for (let f = -scene.preroll; f <= to; f++) {
  const result = await page.evaluate(() => window.__clock.step());
  if (!result.settled) unsettled++;
  if (traceSelectors && f >= from)
    trace.push({
      frame: f,
      els: await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}#${el.id} ${[...el.attributes].filter((a) => a.name !== "class" && !a.value.startsWith("data:")).map((a) => `${a.name}=${a.value.slice(0, 160)}`).join(" ")}`), traceSelectors),
    });
  // The first capture of a run draws differently from one that follows a captured frame (compositor history), so the frame
  // before the first kept one is captured too: a range renders exactly as it does inside the whole scene.
  if (f === from - 1) await capture();
  if (f < from) continue;
  const t0 = Date.now();
  const png = await capture();
  captureMs += Date.now() - t0;
  captured++;
  hashes.push(`${String(f).padStart(4, "0")} ${createHash("sha256").update(png).digest("hex")}`);
  if (allFrames || keep.has(f)) writeFileSync(join(out, "frames", `${String(f).padStart(4, "0")}.png`), png);
  if (ffmpeg) await write(png);
  if (f % 30 === 0) process.stdout.write(`frame ${f}/${to}  ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
}
const elapsed = (Date.now() - started) / 1000;
writeFileSync(join(out, "hashes.txt"), hashes.join("\n") + "\n");
if (traceSelectors) writeFileSync(join(out, "trace.json"), JSON.stringify(trace, null, 1));
await browser.close();
server.close();

if (ffmpeg) {
  ffmpeg.stdin.end();
  const code = await new Promise((ok) => ffmpeg.on("close", ok));
  if (code !== 0) throw new Error(`ffmpeg exited ${code}`);
  if (!noPreview) {
    const preview = spawn(ffmpegBin, ["-y", "-loglevel", "error", "-i", masterPath, "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "16", ...bt709, "-color_range", "tv", "-movflags", "+faststart", join(out, "preview.mp4")], { stdio: "inherit" });
    const previewCode = await new Promise((ok) => preview.on("close", ok));
    if (previewCode !== 0) throw new Error(`ffmpeg preview exited ${previewCode}`);
  }
}

const summary = { scene: sceneName, frames: captured, from, to, preroll: scene.preroll, seconds: elapsed, secondsPerFrame: elapsed / (captured + scene.preroll + from), captureSecondsPerFrame: captureMs / 1000 / Math.max(1, captured), unsettled, unstable, headless, magnify, size: `${width}x${height}@${dsf}`, out };
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary));

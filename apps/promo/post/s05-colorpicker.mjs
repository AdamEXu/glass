// S05: two passes of one deterministic run, part A (frames 0-59) at 4x and part B (60-239) at 8x, cut together on frame 60.
//
//   node post/s05-colorpicker.mjs [--reuse passA0,passA1,passB]
//
// Run it inside the browser lock. Output in out/s05-colorpicker/: passA0/, passA1/, passB/ (render.mjs outputs), final.mov
// (ProRes 422 HQ, 3840x2160, 60 fps, 240 frames), preview.mp4, hashes.txt, and frames/ (links to both passes' PNGs).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "out", "s05-colorpicker");
const ffmpeg = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const ffprobe = existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe";
const FRAMES = 240;
const CUT = 60;
// Part A is two ranges: when frames 0-9 are captured too, the popover that grows from frame 11 keeps a soft rim (about 8
// device px instead of 3) through to frame 59. Frame 10, before it shows, is identical in both runs, so the seam is clean.
const passes = [
  { name: "passA0", magnify: 2, from: 0, to: 9 },
  { name: "passA1", magnify: 2, from: 10, to: CUT - 1 },
  { name: "passB", magnify: 4, from: CUT, to: FRAMES - 1 },
];

const run = (bin, args) => {
  const result = spawnSync(bin, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${bin} ${args.join(" ")} exited ${result.status}`);
};

const reuse = new Set((process.argv.includes("--reuse") ? process.argv[process.argv.indexOf("--reuse") + 1] : "").split(","));
let built = false;
for (const p of passes) {
  if (reuse.has(p.name)) continue;
  run(process.execPath, ["render/render.mjs", "s05-colorpicker", "--magnify", String(p.magnify), "--from", String(p.from), "--to", String(p.to), "--frames", "--master", "prores", "--no-preview", "--out", join(out, p.name), ...(built ? ["--no-build"] : [])]);
  built = true;
}

const list = join(out, "concat.txt");
writeFileSync(list, passes.map((p) => `file '${join(out, p.name, "master.mov")}'\n`).join(""));
const final = join(out, "final.mov");
run(ffmpeg, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+write_colr", final]);
const probe = spawnSync(ffprobe, ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames,width,height,r_frame_rate,codec_name,profile", "-of", "json", final], { encoding: "utf8" });
const stream = JSON.parse(probe.stdout).streams[0];
if (Number(stream.nb_read_frames) !== FRAMES || stream.width !== 3840 || stream.height !== 2160 || stream.r_frame_rate !== "60/1") throw new Error(`final.mov is off: ${JSON.stringify(stream)}`);

const frames = join(out, "frames");
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames);
for (const p of passes)
  for (const name of readdirSync(join(out, p.name, "frames")).filter((n) => /^\d+\.png$/.test(n) && Number.parseInt(n, 10) >= p.from && Number.parseInt(n, 10) <= p.to))
    symlinkSync(join(out, p.name, "frames", name), join(frames, name));
writeFileSync(join(out, "hashes.txt"), passes.map((p) => readFileSync(join(out, p.name, "hashes.txt"), "utf8")).join(""));

run(ffmpeg, ["-y", "-loglevel", "error", "-i", final, "-vf", "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", join(out, "preview.mp4")]);
console.log(JSON.stringify({ final, ...stream }));

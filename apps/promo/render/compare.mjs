// Compares two renders of a scene frame by frame: hashes first, then the pixels of frames whose hashes differ.
//
//   node render/compare.mjs OUT_A OUT_B
//
// Each OUT is a render's output folder (hashes.txt, and frames/ when rendered with --frames).
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [a, b] = process.argv.slice(2);
const ffmpegBin = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const hashes = (dir) => new Map(readFileSync(join(dir, "hashes.txt"), "utf8").trim().split("\n").map((line) => line.split(" ")));
const ha = hashes(a);
const hb = hashes(b);
const shared = [...ha.keys()].filter((f) => hb.has(f));
const differing = shared.filter((f) => ha.get(f) !== hb.get(f));
console.log(`${shared.length} frames in both, ${shared.length - differing.length} identical`);

const decode = async (file) => {
  const ffmpeg = spawn(ffmpegBin, ["-loglevel", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  const chunks = [];
  for await (const chunk of ffmpeg.stdout) chunks.push(chunk);
  return Buffer.concat(chunks);
};
for (const f of differing) {
  const fa = join(a, "frames", `${f}.png`);
  const fb = join(b, "frames", `${f}.png`);
  if (!existsSync(fa) || !existsSync(fb)) {
    console.log(`  ${f}: differs (no frames to compare)`);
    continue;
  }
  const [pa, pb] = await Promise.all([decode(fa), decode(fb)]);
  let pixels = 0;
  let max = 0;
  for (let i = 0; i < pa.length; i += 3) {
    const d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]));
    if (d) pixels++;
    if (d > max) max = d;
  }
  console.log(`  ${f}: ${pixels} pixels differ, by at most ${max}/255`);
}

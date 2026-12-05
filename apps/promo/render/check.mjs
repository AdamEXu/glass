// Looks for one-frame glitches in a rendered sequence: a frame unlike both neighbours while they are like each other.
//
//   node render/check.mjs DIR/frames [--top 10] [--size 960x540] [--crop W:H:X:Y (device px)]
//
// Prints each frame's change from the previous one and a glitch score, (d(i-1,i) + d(i,i+1)) / 2 - d(i-1,i+1), in mean
// 8-bit levels; a flash scores about its own size, smooth motion about zero.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const top = Number(flag("--top", "10"));
const crop = flag("--crop", null);
const [w, h] = flag("--size", crop ? crop.split(":").slice(0, 2).join("x") : "960x540").split("x").map(Number);
const ffmpegBin = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const dir = args[0];
const names = readdirSync(dir).filter((n) => /^-?\d+\.png$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b));
const first = parseInt(names[0]);

const ffmpeg = spawn(ffmpegBin, ["-loglevel", "error", "-start_number", String(first), "-i", join(dir, "%04d.png"), "-vf", `${crop ? `crop=${crop},` : ""}scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
const size = w * h * 3;
const frames = [];
let pending = Buffer.alloc(0);
for await (const chunk of ffmpeg.stdout) {
  pending = Buffer.concat([pending, chunk]);
  while (pending.length >= size) {
    frames.push(pending.subarray(0, size));
    pending = pending.subarray(size);
  }
}

const diff = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};
const steps = frames.map((f, i) => (i ? diff(frames[i - 1], f) : 0));
const scores = frames.map((f, i) => (i && i < frames.length - 1 ? (steps[i] + steps[i + 1]) / 2 - diff(frames[i - 1], frames[i + 1]) : 0));
console.log(`${frames.length} frames from ${first}; largest step ${Math.max(...steps).toFixed(3)}`);
console.log("worst glitch scores (frame: score, step in, step out):");
for (const i of [...scores.keys()].sort((a, b) => scores[b] - scores[a]).slice(0, top))
  console.log(`  ${first + i}: ${scores[i].toFixed(3)}  ${steps[i].toFixed(3)}  ${(steps[i + 1] ?? 0).toFixed(3)}`);

// Lays the score under the rough cut without touching the video stream:
// the 1080p preview gets AAC-LC, the ProRes master gets 24-bit PCM.
//
//   node assemble/mux.mjs [--no-master]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statfsSync, statSync } from "node:fs";
import { join } from "node:path";
import { FPS, OUT, PROMO, TOTAL } from "./shots.mjs";

const RATE = 48000;
const WAV = join(PROMO, "music", "out", "glass-promo-master.wav");
const PREVIEW = join(OUT, "roughcut-preview-1080p.mp4");
const MASTER = join(OUT, "roughcut-master.mov");
const PREVIEW_OUT = join(OUT, "roughcut-preview-1080p-music.mp4");
const MASTER_OUT = join(OUT, "roughcut-master-music.mov");

function ffmpeg(argv) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...argv], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`ffmpeg failed (${r.status})`);
}

function probe(file, stream) {
  const json = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", stream, "-count_packets",
    "-show_entries", "stream=codec_name,start_time,duration,duration_ts,time_base,nb_read_packets,sample_rate,bits_per_raw_sample",
    "-of", "json", file,
  ]);
  return JSON.parse(json).streams[0];
}

for (const f of [WAV, PREVIEW]) if (!existsSync(f)) throw new Error(`missing ${f}`);
const wav = probe(WAV, "a:0");
if (Number(wav.sample_rate) !== RATE || Number(wav.duration_ts) !== (TOTAL / FPS) * RATE) {
  throw new Error(`score is not ${(TOTAL / FPS) * RATE} samples at ${RATE} Hz`);
}

// The native AAC encoder writes an edit list over its 1024-sample priming, so the
// audio track starts at t=0 and the decoded stream lines up with the WAV sample for sample.
ffmpeg([
  "-i", PREVIEW, "-i", WAV,
  "-map", "0:v:0", "-map", "1:a:0",
  "-c:v", "copy",
  "-c:a", "aac", "-profile:a", "aac_low", "-b:a", "320k", "-ar", String(RATE),
  "-movflags", "+faststart", PREVIEW_OUT,
]);

const fs = statfsSync(OUT);
const wantMaster = !process.argv.includes("--no-master") && existsSync(MASTER);
const roomForMaster = wantMaster && fs.bavail * fs.bsize > statSync(MASTER).size * 3;
if (roomForMaster) {
  ffmpeg([
    "-i", MASTER, "-i", WAV,
    "-map", "0:v:0", "-map", "1:a:0",
    "-c:v", "copy", "-c:a", "pcm_s24le", MASTER_OUT,
  ]);
} else if (wantMaster) {
  console.log(`skipped ${MASTER_OUT}: not enough free disk`);
}

for (const file of roomForMaster ? [PREVIEW_OUT, MASTER_OUT] : [PREVIEW_OUT]) {
  const v = probe(file, "v:0");
  const a = probe(file, "a:0");
  const frames = Number(v.nb_read_packets);
  const vEnd = Number(v.start_time) + Number(v.duration);
  const aEnd = Number(a.start_time) + Number(a.duration);
  console.log(
    `${file}\n  video ${v.codec_name} ${frames} frames, start ${v.start_time}, end ${vEnd.toFixed(6)} s` +
      `\n  audio ${a.codec_name} start ${a.start_time}, end ${aEnd.toFixed(6)} s, diff ${((aEnd - vEnd) * 1000).toFixed(3)} ms`,
  );
  if (frames !== TOTAL) throw new Error(`${file}: ${frames} frames, expected ${TOTAL}`);
  if (Number(a.start_time) !== 0 || Number(v.start_time) !== 0) throw new Error(`${file}: stream does not start at 0`);
  if (Math.abs(aEnd - vEnd) >= 1 / FPS) throw new Error(`${file}: audio and video lengths differ by a frame or more`);
}

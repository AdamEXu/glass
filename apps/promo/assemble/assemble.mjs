// Builds the promo rough cut on the treatment's 2760-frame grid: built shots at their film
// ranges, slates for the rest, a text end card, then previews, a click track and a contact sheet.
//
//   node assemble/assemble.mjs [--keep-work] [--reuse-master]
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, rmSync, writeSync } from "node:fs";
import { join } from "node:path";
import { BAR, BEAT, END_CARD_STEPS, FPS, OUT, SHOTS, TOTAL, shotStatus } from "./shots.mjs";
import { renderCaption, renderContactSheet, renderEndCard, renderSlate, withBrowser } from "./stills.mjs";
import { printReport, verify, writeReport } from "./verify.mjs";

const args = new Set(process.argv.slice(2));
const WORK = join(OUT, ".work");
const MASTER = join(OUT, "roughcut-master.mov");
const PREVIEW = join(OUT, "roughcut-preview-1080p.mp4");
const CLICK = join(OUT, "roughcut-preview-1080p-click.mp4");
const SHEET = join(OUT, "roughcut-contact-sheet.png");
const LOCK = "/tmp/promo-render.lock";

if (SHOTS[0].start !== 0 || SHOTS.at(-1).end !== TOTAL || SHOTS.some((s, i) => i && s.start !== SHOTS[i - 1].end)) {
  throw new Error("shot ranges do not tile the film");
}
mkdirSync(WORK, { recursive: true });

function ffmpeg(argv) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-stats", "-y", ...argv], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`ffmpeg failed (${r.status})`);
}

// Other promo agents hold this lock while Chrome renders, so GPU timing runs are not disturbed.
async function withLock(fn) {
  let fd;
  for (let waited = 0; ; waited += 5) {
    try {
      fd = openSync(LOCK, "wx");
      break;
    } catch {
      if (waited % 60 === 0) console.log(`waiting for ${LOCK}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  writeSync(fd, `${process.pid} assemble\n`);
  try {
    return await fn();
  } finally {
    closeSync(fd);
    rmSync(LOCK, { force: true });
  }
}

const stills = { slate: {}, endCard: END_CARD_STEPS.map((_, i) => join(WORK, `endcard-${i}.png`)), caption: {} };
for (const s of SHOTS) {
  if (shotStatus(s) === "slate") stills.slate[s.id] = join(WORK, `slate-${s.id}.png`);
  if (shotStatus(s) === "built" && s.caption) stills.caption[s.id] = join(WORK, `caption-${s.id}.png`);
}

console.log("shots:");
for (const s of SHOTS) console.log(`  ${s.id.padEnd(5)} ${String(s.start).padStart(4)}-${String(s.end).padEnd(4)} ${shotStatus(s)}`);

await withLock(() =>
  withBrowser(async (browser) => {
    for (const s of SHOTS) {
      if (stills.slate[s.id]) await renderSlate(browser, s, stills.slate[s.id]);
      if (stills.caption[s.id]) await renderCaption(browser, s.caption, stills.caption[s.id]);
    }
    for (let i = 0; i < END_CARD_STEPS.length; i++) await renderEndCard(browser, i, stills.endCard[i]);
  }),
);

const TAG = "setsar=1,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv";
const TO_YUV = "scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv422p10le";
const RETIME = "settb=1/60,setpts=N";

function buildMaster() {
  const inputs = [];
  const chains = [];
  const labels = [];
  const still = (file, frames) => {
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", String(frames / FPS), "-i", file);
    return inputs.filter((a) => a === "-i").length - 1;
  };
  const addStill = (file, frames) => {
    const i = still(file, frames);
    const l = `s${labels.length}`;
    chains.push(`[${i}:v]${TO_YUV},trim=end_frame=${frames},${RETIME},${TAG}[${l}]`);
    labels.push(l);
  };

  for (const s of SHOTS) {
    const n = s.end - s.start;
    const status = shotStatus(s);
    if (status === "built") {
      inputs.push("-i", s.master);
      const i = inputs.filter((a) => a === "-i").length - 1;
      const l = `s${labels.length}`;
      // tpad holds the last frame if a master is ever short; trim makes it exactly n either way.
      let chain = `[${i}:v]trim=end_frame=${n},tpad=stop_mode=clone:stop=${n},trim=end_frame=${n},format=yuv422p10le,${RETIME}`;
      if (stills.caption[s.id]) {
        const c = still(stills.caption[s.id], n);
        chains.push(`[${c}:v]format=rgba,scale=out_color_matrix=bt709:out_range=tv,format=yuva422p10le,trim=end_frame=${n},${RETIME}[c${l}]`);
        chain += `[b${l}];[b${l}][c${l}]overlay=format=yuv422p10:eof_action=pass,format=yuv422p10le`;
      }
      chains.push(`${chain},${TAG}[${l}]`);
      labels.push(l);
    } else if (status === "card") {
      END_CARD_STEPS.forEach((f, k) => addStill(stills.endCard[k], (END_CARD_STEPS[k + 1] ?? s.end) - f));
    } else {
      addStill(stills.slate[s.id], n);
    }
  }
  chains.push(`${labels.map((l) => `[${l}]`).join("")}concat=n=${labels.length}:v=1:a=0[v]`);

  ffmpeg([
    ...inputs,
    "-filter_complex", chains.join(";"),
    "-map", "[v]",
    "-frames:v", String(TOTAL),
    "-r", String(FPS),
    "-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", "-pix_fmt", "yuv422p10le",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
    "-an", MASTER,
  ]);
}

if (!(args.has("--reuse-master") && existsSync(MASTER))) buildMaster();

ffmpeg([
  "-i", MASTER,
  "-vf", "scale=1920:1080:flags=lanczos:in_color_matrix=bt709:in_range=tv:out_color_matrix=bt709:out_range=tv,format=yuv420p",
  "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-profile:v", "high", "-pix_fmt", "yuv420p",
  "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
  "-movflags", "+faststart", "-an", PREVIEW,
]);

// 1 kHz ticks on every beat, a 1.5 kHz accent on each bar's downbeat peaking near -20 dBFS.
const sec = BEAT / FPS;
const beat = `floor(t/${sec})`;
const ph = `mod(t\\,${sec})`;
const down = `eq(mod(${beat}\\,${BAR / BEAT})\\,0)`;
const click = `if(lt(${ph}\\,0.04)\\,if(${down}\\,0.1\\,0.05)*sin(2*PI*if(${down}\\,1500\\,1000)*${ph})*exp(-${ph}*90)\\,0)`;
ffmpeg([
  "-i", PREVIEW,
  "-f", "lavfi", "-i", `aevalsrc=${click}|${click}:s=48000:d=${TOTAL / FPS}`,
  "-map", "0:v", "-map", "1:a",
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
  "-movflags", "+faststart", CLICK,
]);

const bars = Array.from({ length: TOTAL / BAR }, (_, b) => b * BAR);
ffmpeg([
  "-i", PREVIEW,
  "-vf", `select='${bars.map((f) => `eq(n\\,${f})`).join("+")}',scale=800:450:flags=lanczos`,
  "-fps_mode", "passthrough", join(WORK, "bar-%02d.png"),
]);
const shotAt = (f) => SHOTS.find((s) => f >= s.start && f < s.end);
await withLock(() =>
  withBrowser((browser) =>
    renderContactSheet(
      browser,
      bars.map((f, i) => {
        const s = shotAt(f);
        return {
          image: join(WORK, `bar-${String(i + 1).padStart(2, "0")}.png`),
          label: `Bar ${i + 1}, frame ${f}`,
          note: `${s.id} ${s.start}-${s.end} ${shotStatus(s)}`,
        };
      }),
      6,
      SHEET,
    ),
  ),
);

const report = verify({ master: MASTER, preview: PREVIEW, clickPreview: CLICK, stills });
writeReport(report);
printReport(report);

if (!args.has("--keep-work")) execFileSync("/usr/bin/trash", [WORK]);
console.log([MASTER, PREVIEW, CLICK, SHEET, join(OUT, "cuts.png"), join(OUT, "verify.json")].join("\n"));

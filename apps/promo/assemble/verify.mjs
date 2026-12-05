import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { END_CARD_STEPS, FPS, OUT, SHOTS, TOTAL, shotStatus } from "./shots.mjs";

const W = 480;
const H = 270;
const FRAME = W * H * 3;

function probe(file, entries, stream = "v:0", extra = []) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-select_streams", stream, ...extra, "-show_entries", entries, "-of", "json", file],
    { encoding: "utf8" },
  );
  return JSON.parse(out);
}

function grab(file, frames, { yuv = true, tile } = {}) {
  const sel = frames.map((n) => `eq(n\\,${n})`).join("+");
  const conv = `scale=${W}:${H}:flags=area${yuv ? ":in_color_matrix=bt709:in_range=tv" : ""},format=rgb24`;
  const args = ["-v", "error", "-i", file];
  if (tile) {
    const pick = tile.picks.map((i) => `eq(n\\,${i})`).join("+");
    args.push(
      "-filter_complex",
      `[0:v]select='${sel}',${conv},split[a][b];[b]select='${pick}',tile=${tile.layout}[t]`,
      "-map", "[a]", "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1",
      "-map", "[t]", "-frames:v", "1", "-update", "1", "-y", tile.path,
    );
  } else {
    args.push("-vf", `select='${sel}',${conv}`, "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1");
  }
  const buf = execFileSync("ffmpeg", args, { maxBuffer: FRAME * (frames.length + 2) });
  if (buf.length !== FRAME * frames.length) throw new Error(`${file}: got ${buf.length / FRAME} of ${frames.length} frames`);
  return new Map(frames.map((n, i) => [n, buf.subarray(i * FRAME, (i + 1) * FRAME)]));
}

const luma = (f) => {
  let s = 0;
  for (let i = 0; i < f.length; i += 3) s += 0.2126 * f[i] + 0.7152 * f[i + 1] + 0.0722 * f[i + 2];
  return s / (f.length / 3);
};
const mad = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
};

// The frame a shot's source should put at shot frame `k` (first or last).
function expected(shot, k, stills) {
  const status = shotStatus(shot);
  if (status === "built") {
    const count = Number(probe(shot.master, "stream=nb_read_packets", "v:0", ["-count_packets"]).streams[0].nb_read_packets);
    return { file: shot.master, frame: Math.min(k, count - 1), yuv: true };
  }
  if (status === "card") {
    const film = shot.start + k;
    const step = END_CARD_STEPS.filter((s) => s <= film).length - 1;
    return { file: stills.endCard[step], frame: 0, yuv: false };
  }
  return { file: stills.slate[shot.id], frame: 0, yuv: false };
}

export function verify({ master, preview, clickPreview, stills }) {
  const report = { files: {}, cuts: [] };

  const m = probe(master, "stream=codec_name,profile,width,height,r_frame_rate,pix_fmt,nb_read_packets,color_primaries,color_transfer,color_space:format=duration", "v:0", ["-count_packets"]);
  const p = probe(preview, "stream=codec_name,profile,width,height,r_frame_rate,pix_fmt,nb_read_packets:format=duration", "v:0", ["-count_packets"]);
  const c = probe(clickPreview, "stream=codec_name,width,height,r_frame_rate,nb_read_packets,sample_rate,channels:format=duration", "v:0", ["-count_packets"]);
  const ca = probe(clickPreview, "stream=codec_name,sample_rate,channels,duration", "a:0");
  const vol = spawnSync("ffmpeg", ["-hide_banner", "-i", clickPreview, "-map", "0:a", "-af", "volumedetect", "-f", "null", "-"], {
    encoding: "utf8",
  }).stderr;
  report.click = {
    maxVolume: vol.match(/max_volume: (\S+ dB)/)?.[1],
    meanVolume: vol.match(/mean_volume: (\S+ dB)/)?.[1],
  };
  report.files.master = { ...m.streams[0], duration: m.format.duration };
  report.files.preview = { ...p.streams[0], duration: p.format.duration };
  report.files.clickPreview = { video: { ...c.streams[0] }, audio: ca.streams[0], duration: c.format.duration };
  report.frameCountsOk =
    Number(m.streams[0].nb_read_packets) === TOTAL &&
    Number(p.streams[0].nb_read_packets) === TOTAL &&
    Number(c.streams[0].nb_read_packets) === TOTAL;

  const cuts = SHOTS.slice(1).map((s) => s.start);
  const frames = [...new Set([0, TOTAL - 1, ...cuts.flatMap((c) => [c - 2, c - 1, c, c + 1])])].sort((a, b) => a - b);
  const pairs = cuts.flatMap((c) => [c - 1, c]);
  const tilePath = join(OUT, "cuts.png");
  const got = grab(master, frames, {
    tile: { picks: pairs.map((f) => frames.indexOf(f)), layout: `4x${Math.ceil(pairs.length / 4)}`, path: tilePath },
  });
  report.cutsImage = tilePath;

  for (let i = 1; i < SHOTS.length; i++) {
    const a = SHOTS[i - 1];
    const b = SHOTS[i];
    const cut = b.start;
    const L = [cut - 2, cut - 1, cut, cut + 1].map((f) => luma(got.get(f)));
    const within = [mad(got.get(cut - 2), got.get(cut - 1)), mad(got.get(cut), got.get(cut + 1))];
    const across = mad(got.get(cut - 1), got.get(cut));
    const ea = expected(a, a.end - a.start - 1, stills);
    const eb = expected(b, 0, stills);
    const fa = grab(ea.file, [ea.frame], { yuv: ea.yuv }).get(ea.frame);
    const fb = grab(eb.file, [eb.frame], { yuv: eb.yuv }).get(eb.frame);
    const lastMatches = mad(got.get(cut - 1), fa);
    const firstMatches = mad(got.get(cut), fb);
    const flash = [1, 2].some((k) => {
      const l = L[k];
      const neighbour = k === 1 ? L[0] : L[3];
      return (l < 6 || l > 250) && Math.abs(l - neighbour) > 12;
    });
    const sourceOk = lastMatches < 3 && firstMatches < 3;
    const placedOk = across > Math.max(...within);
    report.cuts.push({
      cut,
      time: (cut / FPS).toFixed(2),
      from: a.id,
      to: b.id,
      luma: L.map((x) => +x.toFixed(1)),
      madWithinPrev: +within[0].toFixed(2),
      madAcross: +across.toFixed(2),
      madWithinNext: +within[1].toFixed(2),
      madLastVsSource: +lastMatches.toFixed(2),
      madFirstVsSource: +firstMatches.toFixed(2),
      flash,
      result: sourceOk && placedOk && !flash ? "PASS" : "CHECK",
    });
  }
  return report;
}

export function printReport(report) {
  const fm = report.files.master;
  console.log(
    `master: ${fm.codec_name} ${fm.profile} ${fm.width}x${fm.height} ${fm.r_frame_rate} ${fm.pix_fmt} ${fm.nb_read_packets} frames ${fm.duration} s (${fm.color_primaries}/${fm.color_transfer}/${fm.color_space})`,
  );
  const fp = report.files.preview;
  console.log(`preview: ${fp.codec_name} ${fp.profile} ${fp.width}x${fp.height} ${fp.r_frame_rate} ${fp.pix_fmt} ${fp.nb_read_packets} frames ${fp.duration} s`);
  const fc = report.files.clickPreview;
  console.log(
    `click preview: ${fc.video.nb_read_packets} frames, audio ${fc.audio.codec_name} ${fc.audio.sample_rate} Hz ${fc.audio.channels} ch ${fc.audio.duration} s, file ${fc.duration} s`,
  );
  console.log(`click level: max ${report.click.maxVolume}, mean ${report.click.meanVolume}`);
  console.log(`frame counts exact: ${report.frameCountsOk}`);
  console.log("cut   time   from->to     luma c-2/c-1/c/c+1        within/across/within   src last/first  result");
  for (const c of report.cuts) {
    console.log(
      `${String(c.cut).padStart(4)}  ${c.time.padStart(5)}  ${`${c.from}->${c.to}`.padEnd(11)}  ${c.luma.map((x) => x.toFixed(1).padStart(5)).join(" ")}   ${c.madWithinPrev.toFixed(2).padStart(6)} ${c.madAcross.toFixed(2).padStart(6)} ${c.madWithinNext.toFixed(2).padStart(6)}   ${c.madLastVsSource.toFixed(2).padStart(5)} ${c.madFirstVsSource.toFixed(2).padStart(5)}   ${c.result}${c.flash ? " flash" : ""}`,
    );
  }
}

export function writeReport(report) {
  writeFileSync(join(OUT, "verify.json"), JSON.stringify(report, null, 2));
}

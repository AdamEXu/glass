import json
import re
import subprocess
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal
from scipy.ndimage import uniform_filter1d

from dsp import SR, db, nsamp, true_peak_frames
from score import CUES, N, SECTIONS

ONSET_TOL_MS = 5.0
SILENCE = (23.05, 23.98)


def ffmpeg_ebur128(path):
    r = subprocess.run(
        ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    txt = r.stderr[r.stderr.rfind("Summary:") :]
    i = re.search(r"I:\s+(-?[\d.]+) LUFS", txt)
    lra = re.search(r"LRA:\s+(-?[\d.]+) LU", txt)
    tp = re.search(r"True peak:\s+Peak:\s+(-?[\d.inf]+) dBFS", txt)
    return {
        "integrated_lufs": float(i.group(1)) if i else None,
        "lra_lu": float(lra.group(1)) if lra else None,
        "true_peak_dbtp": float(tp.group(1)) if tp else None,
    }


def detect_onsets(mono):
    sos = signal.butter(4, 2500.0, "highpass", fs=SR, output="sos")
    hp = signal.sosfiltfilt(sos, mono)
    env = np.sqrt(np.maximum(uniform_filter1d(hp**2, size=nsamp(0.001)), 0.0))
    rows = []
    for frame, name, kind in CUES:
        if kind != "hit":
            continue
        t = frame / 60.0
        i0 = nsamp(t)
        pre = env[max(0, i0 - nsamp(0.08)) : max(0, i0 - nsamp(0.025))]
        base = float(pre.max()) if pre.size else 0.0
        a = max(0, i0 - nsamp(0.025))
        b = min(N, i0 + nsamp(0.04))
        peak = float(env[a:b].max())
        thr = base + 0.3 * (peak - base)
        j = a + int(np.argmax(env[a:b] > thr))
        rows.append(
            {
                "frame": frame,
                "name": name,
                "expected_ms": t * 1000.0,
                "detected_ms": j / SR * 1000.0,
                "error_ms": (j - i0) / SR * 1000.0,
                "prominence_db": float(db(peak) - db(max(base, 1e-9))),
            }
        )
    return rows, env


def music_out(mono):
    env = np.sqrt(np.maximum(uniform_filter1d(mono**2, size=nsamp(0.004)), 0.0))
    i0 = nsamp(22.9)
    ref = db(np.sqrt(np.mean(mono[i0 : nsamp(23.0)] ** 2)))
    seg = env[nsamp(22.99) : nsamp(23.2)]
    j = nsamp(22.99) + int(np.argmax(db(seg) < ref - 40.0))
    return {"pre_level_dbfs": float(ref), "falls_40db_ms": j / SR * 1000.0, "expected_ms": 23000.0}


def clicks(x):
    events = []
    worst = 0.0
    for ch in range(2):
        s = x[:, ch]
        d2 = s[2:] - 2.0 * s[1:-1] + s[:-2]
        local = np.sqrt(np.maximum(uniform_filter1d(d2**2, size=nsamp(0.02)), 0.0))
        ratio = np.abs(d2) / np.maximum(local, 1e-12)
        ratio[np.abs(d2) < 10 ** (-70 / 20)] = 0.0
        worst = max(worst, float(ratio.max()))
        idx = np.flatnonzero(ratio > 12.0)
        last = -1e9
        for i in idx:
            if i - last > nsamp(0.005):
                events.append({"channel": ch, "time_s": (i + 1) / SR, "ratio": float(ratio[i])})
            last = i
    return events, worst


def sections(x):
    meter = pyln.Meter(SR, block_size=0.4)
    mono = x.mean(axis=1)
    rows = []
    for name, a, b in SECTIONS:
        seg = x[nsamp(a) : nsamp(b)]
        m = mono[nsamp(a) : nsamp(b)]
        rms = db(np.sqrt(np.mean(seg**2)))
        f, p = signal.welch(m, SR, nperseg=4096)
        cen = float((f * p).sum() / max(p.sum(), 1e-30)) if p.sum() > 1e-20 else 0.0
        mid = 0.5 * (seg[:, 0] + seg[:, 1])
        side = 0.5 * (seg[:, 0] - seg[:, 1])
        width = db(np.sqrt(np.mean(side**2))) - db(np.sqrt(np.mean(mid**2))) if np.mean(mid**2) > 1e-20 else float("nan")
        low_share = float(p[f < 120].sum() / max(p.sum(), 1e-30)) if p.sum() > 1e-20 else 0.0
        try:
            lufs = meter.integrated_loudness(seg)
        except ValueError:
            lufs = float("-inf")
        rows.append(
            {"section": name, "start_s": a, "end_s": b, "rms_dbfs": float(rms), "lufs": float(lufs),
             "centroid_hz": cen, "side_minus_mid_db": float(width), "sub_120hz_share": low_share}
        )
    return rows


def plot_spectrogram(mono, path):
    f, t, z = signal.stft(mono.astype(np.float32), SR, nperseg=4096, noverlap=4096 - 512)
    mag = (20 * np.log10(np.abs(z) + 1e-9)).astype(np.float32)
    del z
    fl = np.geomspace(25, 20000, 480)
    img = np.empty((fl.size, mag.shape[1]), np.float32)
    for c in range(mag.shape[1]):
        img[:, c] = np.interp(fl, f, mag[:, c])
    del mag
    fig, ax = plt.subplots(figsize=(26, 9), dpi=100)
    vmax = np.percentile(img, 99.8)
    ax.imshow(img, origin="lower", aspect="auto", extent=[t[0], t[-1], 0, fl.size], cmap="magma", vmin=vmax - 90, vmax=vmax)
    ticks = [30, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]
    ax.set_yticks([np.searchsorted(fl, v) for v in ticks])
    ax.set_yticklabels([f"{v}" if v < 1000 else f"{v // 1000}k" for v in ticks])
    for frame, name, kind in CUES:
        ts = frame / 60.0
        ax.axvline(ts, color="#7fe0ff" if kind == "hit" else "#ffffff", lw=0.8, alpha=0.8, ls="-" if kind == "hit" else "--")
        ax.text(ts + 0.05, fl.size - 4, f"{frame}", color="#7fe0ff", fontsize=8, va="top", rotation=90)
    ax.set_xlim(0, 46)
    ax.set_xticks(np.arange(0, 47, 2))
    ax.set_xlabel("time (s); vertical lines are cue frames (60 fps)")
    ax.set_ylabel("Hz")
    ax.set_title("glass promo master: spectrogram with cue sheet overlay")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_loudness(x, path):
    mono = x.mean(axis=1)
    hop = nsamp(0.02)
    win = nsamp(0.4)
    ms = uniform_filter1d(mono**2, size=win)[::hop]
    tt = np.arange(ms.size) * hop / SR
    pk = np.abs(x).max(axis=1)
    pkf = pk[: (pk.size // hop) * hop].reshape(-1, hop).max(axis=1)
    fig, ax = plt.subplots(figsize=(26, 5), dpi=100)
    ax.plot(tt, 10 * np.log10(ms + 1e-14), color="#f39c3c", lw=1.2, label="400 ms RMS (dBFS)")
    ax.plot(np.arange(pkf.size) * hop / SR, db(pkf), color="#5aa9e6", lw=0.6, alpha=0.7, label="sample peak (dBFS)")
    for name, a, b in SECTIONS:
        ax.axvspan(a, b, color="#888888", alpha=0.06 if SECTIONS.index((name, a, b)) % 2 else 0.0)
        ax.text(a + 0.1, -3, name, fontsize=8)
    for frame, name, kind in CUES:
        ax.axvline(frame / 60.0, color="#444444", lw=0.6, alpha=0.6)
    ax.axhspan(-200, -60, xmin=SILENCE[0] / 46, xmax=SILENCE[1] / 46, color="#2ecc71", alpha=0.25)
    ax.set_ylim(-80, 0)
    ax.set_xlim(0, 46)
    ax.set_xticks(np.arange(0, 47, 2))
    ax.legend(loc="lower right")
    ax.set_title("level over time (arc), cue lines, silence window in green")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_onsets(env, rows, path):
    cols = 5
    r = int(np.ceil(len(rows) / cols))
    fig, axs = plt.subplots(r, cols, figsize=(20, 3.0 * r), dpi=90)
    for ax, row in zip(axs.flat, rows):
        i0 = nsamp(row["expected_ms"] / 1000.0)
        a, b = max(0, i0 - nsamp(0.06)), min(N, i0 + nsamp(0.06))
        tt = (np.arange(a, b) - i0) / SR * 1000.0
        ax.plot(tt, db(env[a:b]), lw=0.8)
        ax.axvline(0, color="k", lw=0.8)
        ax.axvline(row["error_ms"], color="r", lw=0.8, ls="--")
        ax.set_title(f"{row['frame']}: {row['name'][:26]}\nerr {row['error_ms']:+.2f} ms", fontsize=8)
        ax.set_ylim(-90, 0)
        ax.tick_params(labelsize=7)
    for ax in list(axs.flat)[len(rows) :]:
        ax.axis("off")
    fig.suptitle("onsets: 2.5 kHz high band envelope, black = cue frame, red = detected", fontsize=10)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def main(wav):
    wav = Path(wav)
    out = wav.parent / "verify"
    out.mkdir(exist_ok=True)
    info = sf.info(wav)
    x, sr = sf.read(wav, dtype="float64", always_2d=True)
    assert sr == SR
    mono = x.mean(axis=1)

    rep = {"file": str(wav), "samples": int(x.shape[0]), "channels": info.channels, "subtype": info.subtype,
           "duration_s": x.shape[0] / SR}
    rep["pyloudnorm_lufs"] = float(pyln.Meter(SR).integrated_loudness(x))
    rep["ffmpeg"] = ffmpeg_ebur128(wav)
    rep["true_peak_4x_dbtp"] = float(db(true_peak_frames(x.T).max()))
    rep["sample_peak_dbfs"] = float(db(np.abs(x).max()))
    rep["clipped_samples"] = int((np.abs(x) >= 1.0 - 1.0 / 2**23).sum())
    rep["dc_offset_dbfs"] = [float(db(x[:, c].mean())) for c in range(2)]
    a, b = nsamp(SILENCE[0]), nsamp(SILENCE[1])
    rep["silence_rms_dbfs"] = float(db(np.sqrt(np.mean(x[a:b] ** 2))))
    rep["silence_peak_dbfs"] = float(db(np.abs(x[a:b]).max()))
    rep["first_sample"] = [float(v) for v in x[0]]
    rep["last_sample"] = [float(v) for v in x[-1]]
    rep["last_10ms_peak_dbfs"] = float(db(np.abs(x[-nsamp(0.01) :]).max()))
    onsets, env = detect_onsets(mono)
    rep["onsets"] = onsets
    rep["music_out"] = music_out(mono)
    ev, worst = clicks(x)
    rep["clicks"] = {"count": len(ev), "worst_ratio": worst, "events": ev[:20]}
    rep["sections"] = sections(x)

    plot_spectrogram(mono, out / "spectrogram.png")
    plot_loudness(x, out / "loudness.png")
    plot_onsets(env, onsets, out / "onsets.png")

    checks = {
        "exact_length": rep["samples"] == N,
        "lufs_within_0.5": abs(rep["pyloudnorm_lufs"] + 14.0) <= 0.5,
        "true_peak_below_-1": max(rep["true_peak_4x_dbtp"], rep["ffmpeg"]["true_peak_dbtp"] or -99) < -1.0,
        "no_clipping": rep["clipped_samples"] == 0,
        "no_dc": max(rep["dc_offset_dbfs"]) < -80.0,
        "silence_below_-60": rep["silence_rms_dbfs"] <= -60.0,
        "onsets_within_5ms": all(abs(r["error_ms"]) < ONSET_TOL_MS for r in onsets),
        "no_clicks": len(ev) == 0,
        "clean_end": rep["last_10ms_peak_dbfs"] < -70.0 and max(abs(v) for v in rep["last_sample"]) < 1e-6,
    }
    rep["checks"] = checks

    lines = []
    lines.append(f"samples {rep['samples']} ({rep['duration_s']:.6f} s), {rep['channels']} ch, {rep['subtype']}")
    lines.append(f"integrated loudness: pyloudnorm {rep['pyloudnorm_lufs']:.2f} LUFS, ffmpeg {rep['ffmpeg']['integrated_lufs']} LUFS, LRA {rep['ffmpeg']['lra_lu']} LU")
    lines.append(f"true peak: 4x oversampled {rep['true_peak_4x_dbtp']:.2f} dBTP, ffmpeg {rep['ffmpeg']['true_peak_dbtp']} dBTP; sample peak {rep['sample_peak_dbfs']:.2f} dBFS; clipped {rep['clipped_samples']}")
    lines.append(f"DC offset: L {rep['dc_offset_dbfs'][0]:.1f} dBFS, R {rep['dc_offset_dbfs'][1]:.1f} dBFS")
    lines.append(f"silence {SILENCE[0]}-{SILENCE[1]} s: RMS {rep['silence_rms_dbfs']:.1f} dBFS, peak {rep['silence_peak_dbfs']:.1f} dBFS")
    lines.append(f"music out: falls 40 dB at {rep['music_out']['falls_40db_ms']:.2f} ms (cue 23000 ms)")
    lines.append(f"clicks: {len(ev)} flagged, worst second-difference ratio {worst:.1f} (flag at 12)")
    lines.append(f"end: last 10 ms peak {rep['last_10ms_peak_dbfs']:.1f} dBFS, last sample {rep['last_sample']}")
    lines.append("")
    lines.append(f"{'cue':38s} {'frame':>5s} {'expected':>10s} {'detected':>10s} {'error':>8s} {'prom':>6s}")
    for r in onsets:
        lines.append(f"{r['name']:38s} {r['frame']:5d} {r['expected_ms']:10.2f} {r['detected_ms']:10.2f} {r['error_ms']:+8.2f} {r['prominence_db']:6.1f}")
    lines.append("")
    lines.append(f"{'section':18s} {'time':>11s} {'RMS dBFS':>9s} {'LUFS':>7s} {'centroid':>9s} {'S-M dB':>7s} {'<120Hz':>7s}")
    for s in rep["sections"]:
        lines.append(f"{s['section']:18s} {s['start_s']:5.1f}-{s['end_s']:4.1f} {s['rms_dbfs']:9.1f} {s['lufs']:7.1f} {s['centroid_hz']:9.0f} {s['side_minus_mid_db']:7.1f} {s['sub_120hz_share']:7.2f}")
    lines.append("")
    lines += [f"{'PASS' if v else 'FAIL'}  {k}" for k, v in checks.items()]
    text = "\n".join(lines)
    print(text)
    (out / "verify.txt").write_text(text + "\n")
    (out / "verify.json").write_text(json.dumps(rep, indent=2))
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent / "out" / "glass-promo-master.wav"))

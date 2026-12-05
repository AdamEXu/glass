import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf

from dsp import (
    SR,
    butter,
    convolve_stereo,
    filt,
    glue_compress,
    limit,
    make_ir,
    ms_width,
    nsamp,
    pan,
    pingpong,
    true_peak_frames,
    tv_filter,
    db,
)
from score import CUT, DROP, N, compose

OUT = Path(__file__).resolve().parent / "out"
I_CUT = nsamp(CUT)
FADE = nsamp(0.012)
I_DROP = nsamp(DROP)
TARGET_LUFS = -14.0
CEILING_DBTP = -1.5

STEM_GAIN = {"drums": 0.9, "bass": 0.55, "pads": 0.55, "keys": 1.0, "fx": 0.75}
SIDECHAIN_DEPTH = {"drums": 0.0, "bass": 0.5, "pads": 0.28, "keys": 0.1, "fx": 0.12}


def curve(points, log=False):
    ts = np.array([p[0] for p in points]) * SR
    vs = np.array([p[1] for p in points], dtype=np.float64)
    x = np.arange(N, dtype=np.float64)
    if log:
        return np.exp(np.interp(x, ts, np.log(vs)))
    return np.interp(x, ts, vs)


PAD_CUTOFF = [(0, 900), (4, 1100), (8, 1700), (16, 2100), (20, 2300), (23, 6500), (24, 4200), (30, 4200), (31.8, 1500),
              (38, 1500), (40, 2600), (42, 3000), (46, 1100)]
SAW_LEVEL = [(0, 0.7), (8, 0.6), (20, 0.6), (23, 0.9), (24, 0.95), (30, 0.85), (31.8, 0.5), (38, 0.55), (40, 0.75), (46, 0.75)]
AIR_LEVEL = [(0, 0.85), (8, 0.6), (16, 0.6), (23, 0.8), (24, 1.0), (31.8, 0.75), (40, 0.85), (46, 0.85)]
PAD_WIDTH = [(0, 1.15), (23, 1.15), (24, 1.5), (31.4, 1.5), (32.2, 1.1), (40, 1.2), (46, 1.2)]
STEM_LEVEL = {
    "drums": [(0, 1.0), (8, 0.78), (16, 0.82), (20, 0.85), (23, 1.0), (32, 1.0), (46, 1.0)],
    "bass": [(0, 1.0), (8, 0.8), (19, 0.8), (23, 0.95), (24, 1.0), (46, 1.0)],
    "keys": [(0, 1.0), (8, 0.85), (23, 0.9), (24, 1.0), (46, 1.0)],
}
FX_WIDTH = [(0, 1.0), (23.5, 1.0), (24, 1.35), (32, 1.35), (32.5, 1.0), (46, 1.0)]


class Bus:
    def __init__(self, sends=()):
        self.dry = np.zeros((2, N), np.float32)
        self.sends = {k: np.zeros((2, N), np.float32) for k in sends}

    def add(self, t, x, gain=1.0, p=0.0, sends=None):
        x = np.asarray(x, dtype=np.float64)
        if x.ndim == 1:
            x = pan(x, p)
        elif p:
            ang = (np.clip(p, -1, 1) + 1.0) * 0.25 * np.pi
            x = x * (np.array([[np.cos(ang)], [np.sin(ang)]]) * np.sqrt(2.0))
        i0 = nsamp(t)
        if i0 < I_CUT and i0 + x.shape[1] > I_CUT:
            x = x[:, : I_CUT + FADE - i0].copy()
            k = x.shape[1] - (I_CUT - i0)
            x[:, I_CUT - i0 :] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, FADE)))[:k]
        n = min(x.shape[1], N - i0)
        x = x[:, :n] * gain
        self.dry[:, i0 : i0 + n] += x
        for k, v in (sends or {}).items():
            if k not in self.sends:
                raise KeyError(f"bus has no send {k}")
            self.sends[k][:, i0 : i0 + n] += x * v


def split_fx(buf, fn):
    out = np.zeros((2, N), np.float64)
    a = fn(buf[:, : I_CUT + FADE].astype(np.float64))
    a[:, I_CUT:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, FADE)))
    out[:, : I_CUT + FADE] = a
    out[:, I_DROP:] = fn(buf[:, I_DROP:].astype(np.float64))
    return out


def silence_mask():
    m = np.ones(N)
    m[I_CUT : I_CUT + FADE] = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, FADE)))
    m[I_CUT + FADE : I_DROP] = 0.0
    return m


def sidechain_env(kicks):
    env = np.zeros(N)
    n = nsamp(0.45)
    tt = np.arange(n) / SR
    shape = np.clip(tt / 0.004, 0, 1) * np.exp(-np.maximum(tt - 0.004, 0) / 0.11)
    for t, v in kicks:
        i = nsamp(t)
        m = min(n, N - i)
        env[i : i + m] = np.maximum(env[i : i + m], v * shape[:m])
    return env


def build_effects():
    hall_ir = make_ir(4.0, 2.4, 1.5, 0.028, seed=1, early=14, er_span=0.07, damp_hz=11000.0)
    room_ir = make_ir(1.0, 0.45, 0.32, 0.006, seed=2, early=10, er_span=0.03, damp_hz=9000.0)

    def hall(x):
        x = butter(x, "highpass", 220.0, 2)
        return convolve_stereo(x, hall_ir) * 0.9

    def room(x):
        x = butter(x, "highpass", 300.0, 2)
        return convolve_stereo(x, room_ir) * 0.7

    def delay(x):
        return pingpong(x, 0.375, 0.42, 6, lp_hz=4500.0, hp_hz=400.0) * 0.6

    return {"hall": hall, "room": room, "delay": delay}


def render_stems():
    buses = {
        "drums": Bus(("room", "hall")),
        "bass": Bus(()),
        "pad_saw": Bus(("hall",)),
        "pad_air": Bus(("hall",)),
        "keys": Bus(("hall", "delay")),
        "fx": Bus(("hall",)),
    }
    t0 = time.time()
    score = compose(buses)
    print(f"composed {score.ev} events in {time.time() - t0:.1f} s", flush=True)
    fx = build_effects()
    sc = sidechain_env(score.kicks)

    def wet(bus):
        out = bus.dry.astype(np.float64)
        for k, buf in bus.sends.items():
            out += split_fx(buf, fx[k])
        return out

    stems = {}

    cutoff = curve(PAD_CUTOFF, log=True)
    saw = buses.pop("pad_saw")
    saw.dry = tv_filter(saw.dry, "lp", cutoff, 0.9).astype(np.float32)
    saw.sends["hall"] = tv_filter(saw.sends["hall"], "lp", cutoff, 0.9).astype(np.float32)
    pads = wet(saw) * curve(SAW_LEVEL)
    del saw
    air = buses.pop("pad_air")
    pads += wet(air) * curve(AIR_LEVEL)
    del air
    pads = butter(pads, "highpass", 120.0, 2)
    pads = filt(pads, "peak", 350.0, 0.8, -2.0)
    pads = ms_width(pads, curve(PAD_WIDTH))
    stems["pads"] = pads

    drums = buses.pop("drums")
    stems["drums"] = filt(wet(drums), "hp", 30.0)
    del drums

    bass = buses.pop("bass")
    b = butter(bass.dry.astype(np.float64), "highpass", 28.0, 2)
    stems["bass"] = filt(b, "lp", 2500.0)
    del bass, b

    keys = buses.pop("keys")
    stems["keys"] = filt(wet(keys), "hp", 150.0)
    del keys

    fxb = buses.pop("fx")
    stems["fx"] = ms_width(butter(wet(fxb), "highpass", 25.0, 2), curve(FX_WIDTH))
    del fxb

    mask = silence_mask()
    for k in stems:
        g = STEM_GAIN[k] * (1.0 - SIDECHAIN_DEPTH[k] * sc)
        if k in STEM_LEVEL:
            g = g * curve(STEM_LEVEL[k])
        stems[k] = (stems[k] * g * mask).astype(np.float32)
        print(f"  stem {k:6s} peak {db(np.abs(stems[k]).max()):6.1f} dBFS", flush=True)
    print(f"rendered stems in {time.time() - t0:.1f} s", flush=True)
    return stems


def master(stems):
    meter = pyln.Meter(SR)
    mix = np.zeros((2, N))
    for s in stems.values():
        mix += s
    mix = butter(mix, "highpass", 22.0, 2)
    mix = filt(mix, "highshelf", 9500.0, 0.7, 1.5)
    mix = filt(mix, "peak", 280.0, 0.9, -1.0)

    pre = -20.0 - meter.integrated_loudness(mix.T)
    mix *= 10 ** (pre / 20)
    mix, gr = glue_compress(mix, threshold_db=-17.0, ratio=2.0)
    print(f"glue max reduction {-gr.min():.1f} dB", flush=True)

    mask = silence_mask()
    gain_db = TARGET_LUFS - meter.integrated_loudness(mix.T)
    for it in range(6):
        y, g = limit(mix * 10 ** (gain_db / 20), CEILING_DBTP)
        y *= mask
        lufs = meter.integrated_loudness(y.T)
        tp = db(true_peak_frames(y).max())
        print(f"  pass {it}: gain {gain_db:+.2f} dB  lufs {lufs:.2f}  tp {tp:.2f} dBTP  max GR {-g.min():.1f} dB", flush=True)
        if abs(lufs - TARGET_LUFS) < 0.05 and tp <= CEILING_DBTP + 0.2:
            break
        gain_db += TARGET_LUFS - lufs
    total_gain_db = pre + gain_db

    fade_start = nsamp(44.8)
    k = N - fade_start
    y[:, fade_start:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, k)))
    y[:, -1] = 0.0
    rng = np.random.default_rng(424242)
    lsb = 1.0 / 2**23
    dither = (rng.uniform(-0.5, 0.5, (2, N)) + rng.uniform(-0.5, 0.5, (2, N))) * lsb
    dither *= mask
    dither[:, -nsamp(0.01) :] = 0.0
    y = y + dither
    return y.astype(np.float32), total_gain_db


def main():
    OUT.mkdir(exist_ok=True)
    stem_dir = OUT / "stems"
    stem_dir.mkdir(exist_ok=True)
    stems = render_stems()
    y, gain_db = master(stems)
    assert y.shape == (2, N)
    wav = OUT / "glass-promo-master.wav"
    sf.write(wav, y.T, SR, subtype="PCM_24")
    del y

    g = 10 ** (gain_db / 20)
    peak = max(np.abs(s).max() for s in stems.values()) * g
    stem_scale = min(1.0, 0.891 / peak)
    for name, s in stems.items():
        sf.write(stem_dir / f"{name}.wav", (s * g * stem_scale).T, SR, subtype="PCM_24")
    (stem_dir / "README.txt").write_text(
        f"Stems are pre master bus: summed, they give the master before EQ, glue compression and limiting.\n"
        f"They carry the master gain ({gain_db:+.2f} dB) times a common {20*np.log10(stem_scale):+.2f} dB so no stem clips.\n"
    )
    del stems

    mp3 = OUT / "glass-promo-master.mp3"
    if shutil.which("ffmpeg"):
        subprocess.run(
            ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(wav), "-c:a", "libmp3lame", "-b:a", "320k", str(mp3)],
            check=True,
        )
    print(f"wrote {wav}")
    import verify

    return verify.main(wav)


if __name__ == "__main__":
    sys.exit(main())

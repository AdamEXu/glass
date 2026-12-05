import numpy as np
from scipy import signal

from dsp import (
    SR,
    TAU,
    butter,
    env_ar,
    fade_tail,
    filt,
    karplus,
    midi_hz,
    nsamp,
    pan,
    rng_for,
    saw_blep,
    taxis,
    tv_filter,
)

GLASS_RATIOS = np.array([1.0, 2.0, 2.756, 4.0, 5.404, 8.933, 13.34])
GLASS_AMPS = np.array([1.0, 0.16, 0.40, 0.07, 0.17, 0.07, 0.03])


def glass(midi, vel=1.0, dur=3.0, decay=1.3, bright=1.0, seed=0, click=0.25, tine=0.35):
    f0 = float(midi_hz(midi))
    n = nsamp(dur)
    t = taxis(n)
    out = np.zeros((2, n))
    for ch, sgn in enumerate((-1.0, 1.0)):
        y = np.zeros(n)
        for r, a in zip(GLASS_RATIOS, GLASS_AMPS):
            f = f0 * r * (1.0 + sgn * 0.0006 * r)
            if f > 17000.0:
                continue
            tau = decay / r**0.85
            y += a * bright ** np.log2(r) * np.sin(TAU * f * t) * np.exp(-t / tau)
        idx = 2.2 * bright * np.exp(-t / 0.015)
        y += tine * np.sin(TAU * f0 * t + idx * np.sin(TAU * f0 * 3.5 * t)) * np.exp(-t / (decay * 0.35))
        out[ch] = y
    rng = rng_for(seed, 1)
    kn = nsamp(0.004)
    burst = rng.standard_normal(kn) * np.exp(-taxis(kn) / 0.0007)
    burst = butter(burst, "bandpass", [min(5000.0, f0 * 3.0), 13000.0], 2)
    out[:, :kn] += click * bright * burst
    out *= 1.0 - np.exp(-t / 0.0003)
    return fade_tail(out * vel * 0.32, 0.03)


def marimba(midi, vel=1.0, dur=1.4, seed=0):
    f0 = float(midi_hz(midi))
    n = nsamp(dur)
    t = taxis(n)
    base = 0.55 * (440.0 / f0) ** 0.35
    y = np.zeros(n)
    for r, a, td in ((1.0, 1.0, base), (3.93, 0.32 * vel, base * 0.18), (9.24, 0.12 * vel, base * 0.06)):
        if f0 * r < 17000.0:
            y += a * np.sin(TAU * f0 * r * t) * np.exp(-t / td)
    rng = rng_for(seed, 2)
    kn = nsamp(0.003)
    mallet = butter(rng.standard_normal(kn), "lowpass", 3000.0 + 3000.0 * vel, 2) * np.hanning(kn)
    y[:kn] += 0.25 * vel * mallet
    y *= 1.0 - np.exp(-t / 0.0004)
    return fade_tail(y * vel * 0.4, 0.02)


def pluck(midi, vel=1.0, dur=1.6, t60=1.1, bright=0.55, seed=0):
    f0 = float(midi_hz(midi))
    n = nsamp(dur)
    y = karplus(f0, n, t60, bright * (0.6 + 0.4 * vel), seed)
    y = filt(y, "hp", 90.0)
    body = np.sin(TAU * f0 * taxis(n)) * np.exp(-taxis(n) / 0.18) * 0.25
    y = y / (np.abs(y).max() + 1e-9) + body
    y *= 1.0 - np.exp(-taxis(n) / 0.0005)
    return fade_tail(y * vel * 0.3, 0.02)


def saw_pad(notes, dur, attack, release_at, release, seed, detune_cents=9.0):
    n = nsamp(dur)
    rng = rng_for(seed, 3)
    out = np.zeros((2, n))
    for m in notes:
        f = float(midi_hz(m))
        for ch in range(2):
            for k, c in enumerate((-1.0, 0.0, 1.0)):
                cents = c * detune_cents + rng.uniform(-2.5, 2.5)
                ff = f * 2.0 ** (cents / 1200.0)
                lfo = 1.0 + 0.0009 * np.sin(TAU * rng.uniform(0.15, 0.4) * taxis(n) + rng.uniform(0, TAU))
                out[ch] += saw_blep(ff * lfo, n, rng.uniform(0.0, 1.0)) * (0.7 if c else 1.0)
    out *= env_ar(n, attack, release_at, release) / np.sqrt(len(notes) * 3.0)
    return out


def air_pad(notes, dur, attack, release_at, release, seed):
    n = nsamp(dur)
    t = taxis(n)
    rng = rng_for(seed, 4)
    out = np.zeros((2, n))
    for m in notes:
        for interval, amp in ((12, 1.0), (19, 0.45), (24, 0.25)):
            f = float(midi_hz(m + interval))
            if f > 9000.0:
                continue
            trem = 0.6 + 0.4 * np.sin(TAU * rng.uniform(0.08, 0.3) * t + rng.uniform(0, TAU))
            vib = 1.0 + 0.0012 * np.sin(TAU * rng.uniform(3.5, 5.0) * t + rng.uniform(0, TAU))
            ph = np.cumsum(f * vib) / SR
            tone = np.sin(TAU * ph + rng.uniform(0, TAU)) * trem * amp
            breath = filt(rng.standard_normal(n), "bp", f, 60.0) * amp * 0.9
            out += pan(tone + breath, rng.uniform(-0.8, 0.8))
    out *= env_ar(n, attack, release_at, release) / np.sqrt(len(notes) * 1.7)
    return out


def kick(vel=1.0, dur=0.6, f_end=48.0, f_start=150.0, sweep=0.03, decay=0.19, seed=0):
    n = nsamp(dur)
    t = taxis(n)
    f = f_end + (f_start - f_end) * np.exp(-t / sweep)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / decay)
    body = np.tanh(1.6 * body) / np.tanh(1.6)
    rng = rng_for(seed, 5)
    kn = nsamp(0.006)
    click = butter(rng.standard_normal(kn), "bandpass", [1500.0, 7000.0], 2) * np.exp(-taxis(kn) / 0.0012)
    body[:kn] += 0.18 * click
    body *= 1.0 - np.exp(-t / 0.0002)
    return fade_tail(body * vel * 0.9, 0.02)


def snap(vel=1.0, tone_hz=1900.0, dur=0.35, tail=0.11, bursts=3, seed=0):
    n = nsamp(dur)
    t = taxis(n)
    rng = rng_for(seed, 6)
    noise = rng.standard_normal(n)
    env = np.zeros(n)
    for k in range(bursts):
        s = nsamp(0.0085 * k)
        env[s:] += np.exp(-(t[: n - s]) / 0.004) * (1.0 if k == bursts - 1 else 0.6)
    env += 0.5 * np.exp(-t / tail) * np.clip(t / 0.02, 0, 1)
    y = filt(noise * env, "bp", tone_hz, 1.2)
    y += 0.4 * filt(noise * np.exp(-t / 0.02), "hp", 5000.0)
    y *= 1.0 - np.exp(-t / 0.0002)
    return fade_tail(y * vel * 0.9, 0.02)


def tick(vel=1.0, hz=4200.0, seed=0, dur=0.05):
    n = nsamp(dur)
    t = taxis(n)
    rng = rng_for(seed, 7)
    blip = np.sin(TAU * hz * t) * np.exp(-t / 0.004)
    cl = butter(rng.standard_normal(n) * np.exp(-t / 0.0008), "bandpass", [6000.0, 12000.0], 2)
    y = 0.6 * blip + 0.5 * cl
    y *= 1.0 - np.exp(-t / 0.0003)
    return fade_tail(y * vel * 0.35, 0.005)


HAT_RATIOS = np.array([1.0, 1.342, 1.2312, 1.6532, 1.9523, 2.1523])


def hat(vel=1.0, decay=0.035, seed=0):
    n = nsamp(decay * 6 + 0.02)
    t = taxis(n)
    rng = rng_for(seed, 8)
    metal = sum(np.sign(np.sin(TAU * 410.0 * r * t + rng.uniform(0, TAU))) for r in HAT_RATIOS)
    y = 0.45 * metal + rng.standard_normal(n)
    y = butter(y, "highpass", 7500.0, 4) * np.exp(-t / decay)
    y *= 1.0 - np.exp(-t / 0.0002)
    return fade_tail(y * vel * 0.12, 0.01)


def shaker(vel=1.0, seed=0):
    n = nsamp(0.12)
    t = taxis(n)
    rng = rng_for(seed, 9)
    env = np.clip(t / 0.012, 0, 1) ** 2 * np.exp(-np.maximum(t - 0.012, 0) / 0.03)
    y = butter(rng.standard_normal(n) * env, "bandpass", [4500.0, 11000.0], 2)
    return fade_tail(y * vel * 0.16, 0.01)


def rim(vel=1.0, seed=0):
    n = nsamp(0.12)
    t = taxis(n)
    rng = rng_for(seed, 10)
    y = np.sin(TAU * 1650.0 * t) * np.exp(-t / 0.012) + 0.6 * np.sin(TAU * 2930.0 * t) * np.exp(-t / 0.007)
    y += 0.3 * filt(rng.standard_normal(n) * np.exp(-t / 0.002), "hp", 3000.0)
    y *= 1.0 - np.exp(-t / 0.0001)
    return fade_tail(y * vel * 0.28, 0.01)


def thud(vel=1.0, f_start=95.0, f_end=34.0, sweep=0.12, decay=0.9, dur=2.4, seed=0):
    n = nsamp(dur)
    t = taxis(n)
    f = f_end + (f_start - f_end) * np.exp(-t / sweep)
    y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / decay)
    y = np.tanh(1.3 * y) / np.tanh(1.3)
    rng = rng_for(seed, 11)
    body = butter(rng.standard_normal(n), "lowpass", 400.0, 2) * np.exp(-t / 0.06) * 0.5
    y += body
    y *= 1.0 - np.exp(-t / 0.0004)
    return fade_tail(y * vel * 0.9, 0.05)


def knock(vel=1.0, hz=180.0, seed=0):
    n = nsamp(0.4)
    t = taxis(n)
    f = hz * (1.0 + 0.35 * np.exp(-t / 0.01))
    y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.08)
    y += 0.5 * np.sin(TAU * hz * 2.71 * t) * np.exp(-t / 0.03)
    rng = rng_for(seed, 12)
    y += 0.3 * filt(rng.standard_normal(n) * np.exp(-t / 0.003), "bp", 2500.0, 0.8)
    y *= 1.0 - np.exp(-t / 0.0002)
    return fade_tail(y * vel * 0.5, 0.01)


def shimmer(vel=1.0, dur=4.0, decay=1.6, seed=0, base_hz=2100.0):
    n = nsamp(dur)
    t = taxis(n)
    rng = rng_for(seed, 13)
    out = np.zeros((2, n))
    for k in range(18):
        f = base_hz * rng.uniform(1.0, 5.5)
        tau = decay * rng.uniform(0.3, 1.0)
        s = np.sin(TAU * f * t + rng.uniform(0, TAU)) * np.exp(-t / tau) * rng.uniform(0.3, 1.0)
        out += pan(s, rng.uniform(-1.0, 1.0))
    noise = rng.standard_normal((2, n))
    wash = butter(noise, "highpass", 6000.0, 2) * np.exp(-t / (decay * 0.3)) * 0.9
    out = out / 6.0 + wash
    out *= np.clip(t / 0.002, 0, 1)
    return fade_tail(out * vel * 0.2, 0.1)


def noise_riser(dur, f_lo, f_hi, seed, curve=2.2, q=2.0):
    n = nsamp(dur)
    rng = rng_for(seed, 14)
    x = rng.standard_normal((2, n))
    pos = np.linspace(0.0, 1.0, n)
    cutoff = f_lo * (f_hi / f_lo) ** (pos**curve)
    y = tv_filter(x, "bp", cutoff, q)
    y *= pos**curve
    y *= np.sin(0.5 * np.pi * np.clip(pos / 0.05, 0, 1)) ** 2
    return fade_tail(y * 0.5, 0.04)


def reverse_swell(notes, dur, seed, bright=0.9):
    n = nsamp(dur)
    out = np.zeros((2, n))
    for k, m in enumerate(notes):
        g = glass(m, 0.8, dur=dur, decay=dur * 0.7, bright=bright, seed=seed * 31 + k, click=0.0, tine=0.2)
        out += g[:, :n]
    out = out[:, ::-1].copy()
    out *= np.sin(0.5 * np.pi * np.clip(np.linspace(0, 1, n) / 0.3, 0, 1)) ** 2
    return fade_tail(out, 0.035) / max(1.0, np.sqrt(len(notes)))


def bass_line(notes, total_dur, glide=0.03, seed=0):
    n = nsamp(total_dur)
    target = np.full(n, np.nan)
    amp = np.zeros(n)
    for start, dur, midi, vel in notes:
        s = nsamp(start)
        e = min(nsamp(start + dur), n)
        target[s:e] = float(midi)
        ln = e - s
        a = np.minimum(np.clip(np.arange(ln) / nsamp(0.006), 0, 1), np.clip((ln - np.arange(ln)) / nsamp(0.02), 0, 1))
        amp[s:e] = np.maximum(amp[s:e], a * vel)
    valid = ~np.isnan(target)
    if not valid.any():
        return np.zeros(n), np.zeros(n)
    idx = np.where(valid, np.arange(n), 0)
    np.maximum.accumulate(idx, out=idx)
    first = np.argmax(valid)
    target[:first] = target[first]
    target = target[idx]
    target[:first] = target[first]
    a = np.exp(-1.0 / (glide * SR))
    pitch = signal.lfilter([1.0 - a], [1.0, -a], target - target[0]) + target[0]
    f = midi_hz(pitch)
    ph = TAU * np.cumsum(f) / SR
    sub = np.sin(ph)
    mid = np.sin(2 * ph) * 0.5 + np.sin(3 * ph) * 0.18
    mid = np.tanh(1.5 * (sub * 0.6 + mid)) - np.tanh(1.5 * sub * 0.6)
    amp = filt(amp, "lp", 200.0)
    return sub * amp, mid * amp

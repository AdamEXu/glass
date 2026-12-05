import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
TAU = 2.0 * np.pi


def rng_for(*keys):
    return np.random.default_rng([20260417, *[int(k) & 0xFFFFFFFF for k in keys]])


def midi_hz(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=np.float64) - 69.0) / 12.0)


def db(x):
    return 20.0 * np.log10(np.maximum(np.abs(x), 1e-12))


def undb(d):
    return 10.0 ** (np.asarray(d, dtype=np.float64) / 20.0)


def taxis(n):
    return np.arange(n, dtype=np.float64) / SR


def nsamp(seconds):
    return int(round(seconds * SR))


def fade_tail(x, seconds=0.006):
    k = min(nsamp(seconds), x.shape[-1])
    if k > 0:
        x[..., -k:] *= 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, k)))
    return x


def env_perc(n, attack, tau, curve_tail=0.006):
    t = taxis(n)
    a = np.clip(t / max(attack, 1e-5), 0.0, 1.0)
    e = np.sin(0.5 * np.pi * a) ** 2 * np.exp(-np.maximum(t - attack, 0.0) / tau)
    return fade_tail(e, curve_tail)


def env_ar(n, attack, hold, release):
    t = taxis(n)
    up = np.sin(0.5 * np.pi * np.clip(t / max(attack, 1e-5), 0.0, 1.0)) ** 2
    down = np.where(t > hold, np.exp(-(t - hold) / max(release, 1e-5)), 1.0)
    return fade_tail(up * down, 0.02)


def pan(mono, p, width=1.0):
    ang = (np.clip(p, -1.0, 1.0) + 1.0) * 0.25 * np.pi
    return np.stack([mono * np.cos(ang), mono * np.sin(ang)]) * np.sqrt(2.0)


def biquad(kind, f, q=0.707, gain_db=0.0):
    f = min(max(f, 5.0), SR * 0.49)
    w = TAU * f / SR
    cw, sw = np.cos(w), np.sin(w)
    alpha = sw / (2.0 * q)
    A = 10.0 ** (gain_db / 40.0)
    if kind == "lp":
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "hp":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "bp":
        b = [alpha, 0.0, -alpha]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "peak":
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]
        a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    elif kind == "lowshelf":
        sq = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) - (A - 1) * cw + sq), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sq)]
        a = [(A + 1) + (A - 1) * cw + sq, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sq]
    elif kind == "highshelf":
        sq = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) + (A - 1) * cw + sq), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sq)]
        a = [(A + 1) - (A - 1) * cw + sq, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sq]
    else:
        raise ValueError(kind)
    b = np.array(b) / a[0]
    a = np.array(a) / a[0]
    return b, a


def filt(x, kind, f, q=0.707, gain_db=0.0):
    b, a = biquad(kind, f, q, gain_db)
    return signal.lfilter(b, a, x, axis=-1)


def butter(x, kind, f, order=2):
    sos = signal.butter(order, f, btype=kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def tv_filter(x, kind, cutoff, q=0.707, block=128):
    x = np.atleast_2d(x)
    out = np.empty_like(x, dtype=np.float64)
    n = x.shape[-1]
    zi = np.zeros((x.shape[0], 2))
    for s in range(0, n, block):
        e = min(s + block, n)
        b, a = biquad(kind, float(cutoff[min(s + block // 2, n - 1)]), q)
        out[:, s:e], zi = signal.lfilter(b, a, x[:, s:e], axis=-1, zi=zi)
    return out


def phase_cycles(freq, n, phase0=0.0):
    if np.isscalar(freq):
        return phase0 + freq * np.arange(n, dtype=np.float64) / SR
    return phase0 + np.concatenate(([0.0], np.cumsum(freq[:-1] / SR)))


def saw_blep(freq, n, phase0=0.0):
    ph = phase_cycles(freq, n, phase0) % 1.0
    dt = (np.full(n, freq) if np.isscalar(freq) else freq) / SR
    y = 2.0 * ph - 1.0
    lo = ph < dt
    x = ph[lo] / dt[lo]
    y[lo] -= x + x - x * x - 1.0
    hi = ph > 1.0 - dt
    x = (ph[hi] - 1.0) / dt[hi]
    y[hi] -= x * x + x + x + 1.0
    return y


def karplus(freq, n, t60, bright, seed):
    period = SR / freq
    N = int(np.floor(period - 0.5 - 0.1))
    d = period - N - 0.5
    c = (1.0 - d) / (1.0 + d)
    g = 0.001 ** (period / (t60 * SR))
    rng = rng_for(seed)
    burst = rng.uniform(-1.0, 1.0, int(np.ceil(period)))
    burst = signal.lfilter([bright], [1.0, -(1.0 - bright)], burst)
    burst -= burst.mean()
    exc = np.zeros(n)
    exc[: burst.size] = burst * np.hanning(burst.size + 2)[1:-1]
    a_l = np.array([1.0, c])
    b_l = g * 0.5 * np.convolve([1.0, 1.0], [c, 1.0])
    a = np.zeros(N + 3)
    a[:2] = a_l
    a[N : N + 3] -= b_l
    return signal.lfilter(a_l, a, exc)


def make_ir(seconds, rt_low, rt_high, predelay, seed, early=12, er_span=0.06, damp_hz=9000.0):
    n = nsamp(seconds)
    t = taxis(n)
    rng = rng_for(seed)
    edges = [20.0, 200.0, 700.0, 2000.0, 5000.0, 11000.0, 20000.0]
    rts = np.geomspace(rt_low, rt_high, len(edges) - 1)
    ir = np.zeros((2, n))
    for ch in range(2):
        noise = rng.standard_normal(n)
        for (lo, hi), rt in zip(zip(edges[:-1], edges[1:]), rts):
            if hi >= 20000.0:
                band = butter(noise, "highpass", lo, 4)
            else:
                band = butter(noise, "bandpass", [lo, hi], 3)
            ir[ch] += band * np.exp(-6.9078 * t / rt)
        for _ in range(early):
            k = int(rng.uniform(0.004, er_span) * SR)
            ir[ch, k] += rng.choice([-1.0, 1.0]) * rng.uniform(0.3, 1.0) * 6.0 * np.exp(-k / SR / 0.05)
    ir = butter(ir, "lowpass", damp_hz, 2)
    ir *= 1.0 - np.exp(-t / 0.006)
    pd = nsamp(predelay)
    ir = np.concatenate([np.zeros((2, pd)), ir], axis=1)[:, :n]
    ir = fade_tail(ir, 0.2)
    ir /= np.sqrt((ir**2).sum(axis=1, keepdims=True))
    return ir


def convolve_stereo(x, ir):
    return np.stack([signal.oaconvolve(x[ch], ir[ch])[: x.shape[1]] for ch in range(2)])


def pingpong(x, delay_s, feedback, taps, lp_hz=5000.0, hp_hz=300.0):
    n = x.shape[1]
    mono = 0.5 * (x[0] + x[1])
    mono = filt(mono, "hp", hp_hz)
    out = np.zeros((2, n))
    d = nsamp(delay_s)
    tap = mono
    for k in range(1, taps + 1):
        tap = filt(tap, "lp", lp_hz) * feedback if k > 1 else filt(tap, "lp", lp_hz)
        s = d * k
        if s >= n:
            break
        out[k % 2, s:] += tap[: n - s]
        out[(k + 1) % 2, s:] += 0.25 * tap[: n - s]
    return out


def ms_width(x, width):
    mid = 0.5 * (x[0] + x[1])
    side = 0.5 * (x[0] - x[1]) * width
    return np.stack([mid + side, mid - side])


def follower_db(x, window_s):
    p = (x**2).max(axis=0) if x.ndim == 2 else x**2
    a = np.exp(-1.0 / (window_s * SR))
    ms = signal.lfilter([1.0 - a], [1.0, -a], p)
    return 10.0 * np.log10(np.maximum(ms, 1e-14))


def glue_compress(x, threshold_db, ratio, window_s=0.03, smooth_s=0.06):
    lvl = follower_db(x, window_s)
    over = np.maximum(lvl - threshold_db, 0.0)
    gr = -over * (1.0 - 1.0 / ratio)
    a = np.exp(-1.0 / (smooth_s * SR))
    gr = signal.lfilter([1.0 - a], [1.0, -a], gr)
    return x * undb(gr), gr


def true_peak_frames(x, os=4, chunk=1 << 18, pad=512):
    n = x.shape[-1]
    out = np.empty(n)
    for s in range(0, n, chunk):
        e = min(s + chunk, n)
        a, b = max(0, s - pad), min(n, e + pad)
        up = signal.resample_poly(x[:, a:b], os, 1, axis=-1)
        pk = np.abs(up).max(axis=0)[(s - a) * os : (e - a) * os]
        out[s:e] = pk.reshape(e - s, os).max(axis=1)
    return out


def limit(x, ceiling_db, lookahead_s=0.0015, release_db_s=30.0):
    n = x.shape[1]
    pk = np.maximum(true_peak_frames(x), np.abs(x).max(axis=0))
    req = np.minimum(0.0, ceiling_db - db(pk))
    idx = np.arange(n, dtype=np.float64)
    la = max(nsamp(lookahead_s), 1)
    att = 12.0 / la
    rel = release_db_s / SR
    g_rel = rel * idx + np.minimum.accumulate(req - rel * idx)
    g_att = -att * idx + np.minimum.accumulate((req + att * idx)[::-1])[::-1]
    g = np.minimum(np.minimum(g_rel, g_att), 0.0)
    w = max(la // 2, 1)
    g = minimum_filter1d(g, 2 * w + 1)
    g = uniform_filter1d(g, 2 * w + 1)
    return x * undb(g), g

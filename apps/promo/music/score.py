import numpy as np

import instruments as ins
from dsp import SR, TAU, env_ar, midi_hz, nsamp, pan, rng_for, taxis

BPM = 120
FPS = 60
DURATION = 46.0
N = 2_208_000
CUT = 23.0
DROP = 24.0

CUES = [
    (0, "Word 1, lens already moving", "hit"),
    (60, "Word 2", "hit"),
    (120, "Word 3", "hit"),
    (360, "Blur becomes glass", "hit"),
    (480, "World goes dark, groove in", "hit"),
    (630, "Slider hits end stop", "hit"),
    (780, "Colour lens grab (green)", "hit"),
    (840, "Colour lens grab (red)", "hit"),
    (900, "Colour lens grab (blue)", "hit"),
    (1020, "Tab selection lands", "hit"),
    (1200, "Montage cut: Menu", "hit"),
    (1260, "Montage cut: Sheet", "hit"),
    (1320, "Montage cut: Container", "hit"),
    (1380, "Cut to paper, music out", "out"),
    (1440, "Fold lands, the drop", "hit"),
    (1770, "Strip selection lands", "hit"),
    (1920, "Code", "hit"),
    (2100, "Component: GlassEffect", "hit"),
    (2160, "Component: Toggle", "hit"),
    (2220, "Component: Button", "hit"),
    (2280, "Toggle turns on", "hit"),
    (2400, "End card", "hit"),
    (2520, "Wordmark, final hit", "hit"),
    (2550, "Lockup line 2", "hit"),
    (2580, "Lockup line 3", "hit"),
    (2610, "Lockup line 4", "hit"),
    (2640, "Picture static", "mark"),
    (2760, "Out", "end"),
]

SECTIONS = [
    ("Intro", 0.0, 4.0),
    ("Tick pulse", 4.0, 8.0),
    ("Groove", 8.0, 16.0),
    ("Groove + melody", 16.0, 20.0),
    ("Build", 20.0, 23.0),
    ("Silence", 23.0, 24.0),
    ("Drop", 24.0, 32.0),
    ("Breakdown", 32.0, 40.0),
    ("Resolution", 40.0, 46.0),
]

D = [50, 57, 61, 64, 66]
G = [50, 54, 57, 59, 61]
ASUS = [52, 57, 59, 62, 64]
A = [52, 57, 61, 64, 69]
BM = [50, 54, 57, 59, 64]
FSM = [49, 54, 57, 61, 64]
EM = [52, 55, 59, 62, 66]
D69 = [50, 57, 62, 64, 66, 71]

CHORDS = [
    (0.0, 4.0, D, 38),
    (4.0, 6.0, G, 31),
    (6.0, 8.0, ASUS, 33),
    (8.0, 10.0, D, 38),
    (10.0, 12.0, BM, 35),
    (12.0, 14.0, G, 31),
    (14.0, 15.0, ASUS, 33),
    (15.0, 16.0, A, 33),
    (16.0, 18.0, D, 38),
    (18.0, 20.0, FSM, 30),
    (20.0, 22.0, G, 31),
    (22.0, 23.0, ASUS, 33),
    (24.0, 26.0, D, 38),
    (26.0, 28.0, BM, 35),
    (28.0, 30.0, G, 31),
    (30.0, 31.0, ASUS, 33),
    (31.0, 32.0, A, 33),
    (32.0, 34.0, BM, 35),
    (34.0, 36.0, G, 31),
    (36.0, 38.0, EM, 28),
    (38.0, 39.0, ASUS, 33),
    (39.0, 40.0, A, 33),
    (40.0, 42.0, G, 31),
    (42.0, 46.0, D69, 38),
]


def chord_at(t):
    for s, e, notes, root in CHORDS:
        if s <= t < e:
            return notes, root
    return CHORDS[-1][2], CHORDS[-1][3]


def bt(bar, beat=0.0):
    return (bar - 1) * 2.0 + beat * 0.5


class Score:
    def __init__(self, buses):
        self.b = buses
        self.kicks = []
        self.ev = 0

    def seed(self):
        self.ev += 1
        return self.ev

    def kick(self, t, vel=1.0):
        self.kicks.append((t, vel))
        self.b["drums"].add(t, ins.kick(vel, seed=self.seed()), sends={"room": 0.08})

    def snap(self, t, vel=0.8, tone=1900.0, room=0.25, hall=0.0, p=0.0):
        self.b["drums"].add(t, ins.snap(vel, tone, seed=self.seed()), p=p, sends={"room": room, "hall": hall})

    def hat(self, t, vel=0.6, decay=0.035, p=0.15):
        self.b["drums"].add(t, ins.hat(vel, decay, seed=self.seed()), p=p, sends={"room": 0.1})

    def shaker(self, t, vel=0.5, p=-0.35):
        self.b["drums"].add(t, ins.shaker(vel, seed=self.seed()), p=p, sends={"room": 0.15})

    def tick(self, t, vel=0.5, hz=4200.0, p=0.0, room=0.12):
        self.b["drums"].add(t, ins.tick(vel, hz, seed=self.seed()), p=p, sends={"room": room})

    def rim(self, t, vel=0.5, p=0.2):
        self.b["drums"].add(t, ins.rim(vel, seed=self.seed()), p=p, sends={"room": 0.3})

    def glass(self, t, midi, vel=0.8, p=0.0, decay=1.4, bright=1.0, hall=0.3, delay=0.15, click=0.25, dur=None):
        dur = dur or min(decay * 4.0, 6.0)
        x = ins.glass(midi, vel, dur, decay, bright, seed=self.seed(), click=click)
        self.b["keys"].add(t, x, p=p, sends={"hall": hall, "delay": delay})

    def stab(self, t, notes, vel=0.8, decay=1.6, bright=1.0, spread=0.7, hall=0.35):
        k = len(notes)
        for i, m in enumerate(notes):
            p = 0.0 if k == 1 else -spread + 2 * spread * i / (k - 1)
            self.glass(t, m, vel / np.sqrt(k) * 1.5, p, decay, bright, hall, 0.08, click=0.3 / np.sqrt(k))

    def marimba(self, t, midi, vel=0.7, p=0.0):
        self.b["keys"].add(t, ins.marimba(midi, vel, seed=self.seed()), p=p, sends={"hall": 0.18, "delay": 0.1})

    def pluck(self, t, midi, vel=0.7, p=0.0, t60=1.0):
        self.b["keys"].add(t, ins.pluck(midi, vel, t60=t60, seed=self.seed()), p=p, sends={"hall": 0.22, "delay": 0.18})

    def lead(self, t, midi, beats, vel=0.8, p=0.0):
        dur = beats * 0.5
        self.glass(t, midi, vel * 0.9, p, decay=1.1, bright=0.85, hall=0.35, delay=0.3, click=0.2)
        n = nsamp(dur + 0.4)
        tt = taxis(n)
        f = float(midi_hz(midi - 12))
        vib = 1.0 + 0.003 * np.sin(TAU * 5.0 * tt) * np.clip((tt - 0.15) / 0.2, 0, 1)
        tone = np.sin(TAU * np.cumsum(f * vib) / SR) + 0.25 * np.sin(2 * TAU * np.cumsum(f * vib) / SR)
        tone *= env_ar(n, 0.02, dur, 0.12) * vel * 0.12
        self.b["keys"].add(t, tone, p=-p * 0.5, sends={"hall": 0.3, "delay": 0.25})

    def fx(self, t, x, p=0.0, hall=0.4, gain=1.0):
        self.b["fx"].add(t, x, gain=gain, p=p, sends={"hall": hall})

    def thud(self, t, vel=1.0, **kw):
        self.b["fx"].add(t, ins.thud(vel, seed=self.seed(), **kw), sends={"hall": 0.08})

    def knock(self, t, vel=0.8, hz=180.0, p=0.0):
        self.b["drums"].add(t, ins.knock(vel, hz, seed=self.seed()), p=p, sends={"room": 0.3})

    def shimmer(self, t, vel=0.6, dur=4.0, decay=1.6):
        self.fx(t, ins.shimmer(vel, dur, decay, seed=self.seed()), hall=0.5)

    def pads(self, start, end, notes, attack, release=0.7, saw=1.0, air=1.0):
        dur = end - start + release * 5.0
        hold = end - start
        sd = self.seed()
        if saw:
            self.b["pad_saw"].add(start, ins.saw_pad(notes, dur, attack, hold, release, sd) * saw, sends={"hall": 0.35})
        if air:
            self.b["pad_air"].add(start, ins.air_pad(notes, dur, attack * 1.5, hold, release * 1.3, sd) * air, sends={"hall": 0.5})


def bass_pattern(section_start, section_end, pattern, vel=1.0, octave=0):
    notes = []
    t0 = section_start
    while t0 < section_end - 1e-9:
        for beat, dur, step in pattern:
            t = t0 + beat * 0.5
            if t >= section_end - 1e-9:
                continue
            _, root = chord_at(t)
            d = min(dur * 0.5, section_end - t)
            notes.append((t, d, root + step + octave, vel))
        t0 += 2.0
    return notes


def compose(buses):
    s = Score(buses)

    attacks = {0.0: 0.35, 8.0: 0.04, 24.0: 0.02, 32.0: 0.05, 42.0: 0.02}
    for start, end, notes, _ in CHORDS:
        if start >= 42.0:
            s.pads(start, 46.5, notes, 0.02, release=1.1, saw=1.0, air=1.0)
        else:
            s.pads(start, end, notes, attacks.get(start, 0.25), release=0.6 if end != CUT else 0.3)

    s.glass(0.0, 78, 0.9, -0.3, decay=1.8, hall=0.4, delay=0.25)
    s.glass(1.0, 81, 0.9, 0.3, decay=1.8, hall=0.4, delay=0.25)
    s.glass(2.0, 85, 0.95, 0.0, decay=2.0, hall=0.4, delay=0.25)
    s.glass(3.0, 88, 0.3, 0.5, decay=1.2, hall=0.5, delay=0.3, click=0.05)
    s.glass(3.5, 83, 0.22, -0.5, decay=1.0, hall=0.5, delay=0.3, click=0.05)

    for k in range(8):
        t = 4.0 + k * 0.5
        s.tick(t, 0.75 if k % 2 == 0 else 0.5, 4200.0 if k % 2 == 0 else 5200.0, p=-0.25 if k % 2 else 0.25)
    s.glass(4.0, 86, 0.45, -0.4, decay=1.4)
    s.glass(5.0, 83, 0.4, 0.4, decay=1.4)
    s.fx(5.0, ins.reverse_swell([76, 81, 83], 1.0, seed=60, bright=0.45), hall=0.2, gain=0.5)
    s.stab(6.0, [76, 81, 83, 88], 0.95, decay=1.8)
    s.shimmer(6.0, 0.45, 3.0, 1.0)
    s.tick(6.0, 0.9, 6000.0)
    for k in range(8):
        t = 7.0 + k * 0.125
        s.tick(t, 0.25 + 0.08 * k, 4800.0 + 200.0 * k, p=0.3 if k % 2 else -0.3)
    s.fx(6.6, ins.noise_riser(1.4, 400.0, 6500.0, seed=70), hall=0.3, gain=0.35)
    s.fx(7.0, ins.reverse_swell([74, 78, 81], 1.0, seed=71, bright=0.4), hall=0.2, gain=0.6)

    groove_pattern = [(0, 1.25, 0), (1.5, 0.5, 0), (2, 0.75, 0), (2.75, 0.25, 12), (3, 0.5, 7), (3.5, 0.5, 0)]
    drop_pattern = [(0, 1.75, 0), (1.75, 0.25, 7), (2, 1.5, 0), (3.5, 0.5, 12)]
    bass_a = bass_pattern(8.0, 22.0, groove_pattern, 1.0)
    bass_a += [(22.0 + k * 0.25, 0.22, 33, 1.0) for k in range(2)]
    bass_a += [(22.5 + k * 0.125, 0.11, 33 + (0, 12, 7, 12)[k % 4], 0.95) for k in range(4)]
    bass_b = bass_pattern(24.0, 30.0, drop_pattern, 1.0)
    bass_b += [(30.0, 1.9, 33, 0.85)]
    bass_b += bass_pattern(32.0, 40.0, [(0, 3.5, 0), (3.5, 0.5, 12)], 0.55)
    bass_b += [(40.0, 1.95, 31, 0.75), (42.0, 3.6, 38, 0.95)]
    for notes, start in ((bass_a, 8.0), (bass_b, 24.0)):
        rel = [(t - start, d, m, v) for t, d, m, v in notes]
        end = max(t + d for t, d, _, _ in rel) + 0.1
        sub, mid = ins.bass_line(rel, end, glide=0.025)
        buses["bass"].add(start, pan(sub * 0.55, 0.0) + pan(mid * 0.32, 0.0))

    for bar in range(5, 13):
        t0 = bt(bar)
        kicks = [0, 2] + ([2.75] if bar % 2 == 0 else [])
        if bar >= 11:
            kicks = [0, 1, 2, 3]
        for k in kicks:
            if t0 + k * 0.5 < CUT:
                s.kick(t0 + k * 0.5, 1.0 if k in (0, 2) else 0.8)
        for k in (1, 3):
            s.snap(t0 + k * 0.5, 0.8, p=0.05)
        for k in range(8):
            t = t0 + k * 0.25
            if k % 2 == 1:
                s.hat(t, 0.6 if k in (1, 5) else 0.5)
            else:
                s.hat(t, 0.22, p=-0.1)
        for k in range(16):
            if bar < 11 or k < 8:
                s.tick(t0 + k * 0.125, 0.16 + (0.1 if k % 4 == 0 else 0.0), 5200.0 if k % 2 else 4400.0, p=0.5 if k % 2 else -0.5, room=0.05)
        if bar >= 9:
            for k in range(8):
                s.shaker(t0 + k * 0.25, 0.55 if k % 2 else 0.3)
        if bar <= 8:
            notes, _ = chord_at(t0)
            tones = sorted(m + 12 for m in notes)
            for beat, idx, vel in ((0.5, 2, 0.6), (1.5, 4, 0.55), (2.25, 3, 0.45), (3.0, 1, 0.5), (3.5, 3, 0.45)):
                s.marimba(t0 + beat * 0.5, tones[idx], vel, p=0.35 if idx % 2 else -0.35)

    s.stab(8.0, [74, 78, 81], 0.85, decay=1.6)
    s.shimmer(8.0, 0.4, 3.0, 1.2)
    s.knock(10.5, 1.0, 150.0)
    s.glass(10.5, 95, 0.7, 0.45, decay=1.0, hall=0.4, delay=0.3)
    s.shimmer(10.5, 0.25, 2.0, 0.6)
    for t, m, p in ((13.0, 86, -0.4), (14.0, 88, 0.4), (15.0, 93, 0.0)):
        s.glass(t, m, 0.8, p, decay=1.3, hall=0.35, delay=0.3, click=0.4)
        s.tick(t, 0.6, 6400.0, p=p)

    melody = [
        (0.0, 81, 1.0), (1.0, 78, 0.5), (1.5, 76, 0.5), (2.0, 81, 1.0), (3.0, 83, 0.5), (3.5, 85, 0.5),
        (4.0, 85, 1.5), (5.5, 83, 0.5), (6.0, 81, 1.0), (7.0, 76, 1.0),
    ]
    for beat, m, beats in melody:
        s.lead(16.0 + beat * 0.5, m, beats, 1.0 if beat == 2.0 else 0.75, p=0.1)
    s.tick(17.0, 0.8, 6000.0)
    s.shimmer(17.0, 0.25, 2.0, 0.7)

    for t, chord, v in ((20.0, [74, 78, 81, 83], 0.4), (21.0, [74, 78, 81, 86], 0.55), (22.0, [76, 81, 83, 88], 0.7)):
        s.stab(t, chord, 0.95, decay=1.2)
        s.knock(t, 0.9, 110.0)
        s.snap(t, 0.9, 2200.0, room=0.3)
        s.shimmer(t, v, 2.5, 1.0)
    for k in range(4):
        s.snap(21.5 + k * 0.125, 0.3 + 0.05 * k, 2000.0, p=0.1)
    for k in range(8):
        s.snap(22.0 + k * 0.125, 0.4 + 0.07 * k, 1700.0 + 220.0 * k, p=-0.1 if k % 2 else 0.1)
    s.fx(20.0, ins.noise_riser(3.0, 300.0, 9000.0, seed=80, curve=2.5), hall=0.25, gain=0.55)
    arp = [76, 81, 83, 86, 88, 93, 95, 98]
    for k, m in enumerate(arp):
        s.glass(22.0 + k * 0.125, m, 0.35 + 0.05 * k, p=-0.6 + 0.17 * k, decay=0.8, hall=0.3, delay=0.1, click=0.3)

    s.thud(24.0, 1.0)
    s.kick(24.0, 1.0)
    s.stab(24.0, [74, 78, 81, 86, 88], 1.1, decay=2.2, spread=0.9, hall=0.45)
    s.shimmer(24.0, 1.0, 5.0, 2.2)
    for bar in range(13, 17):
        t0 = bt(bar)
        kicks = [0, 1.75] if bar < 16 else []
        for k in kicks:
            if t0 + k * 0.5 > 24.0:
                s.kick(t0 + k * 0.5, 1.0 if k == 0 else 0.75)
        s.snap(t0 + 1.0, 1.0, 1700.0, room=0.35, hall=0.25)
        s.snap(t0 + 1.0, 0.6, 2600.0, room=0.2, p=0.2)
        for k in range(8):
            if bar == 16 and k >= 4:
                break
            s.hat(t0 + k * 0.25, 0.5 if k % 2 else 0.25, p=0.25)
        if bar < 16:
            s.hat(t0 + 1.75, 0.5, decay=0.18, p=-0.25)
            for k in range(8):
                s.shaker(t0 + k * 0.25, 0.5 if k % 2 else 0.3, p=-0.45)
        rng = rng_for(900 + bar)
        if bar < 16:
            for k in range(16):
                if k and rng.uniform() < 0.3:
                    m = int(rng.choice([86, 88, 90, 93, 95, 98]))
                    s.glass(t0 + k * 0.125, m, rng.uniform(0.15, 0.3), rng.uniform(-0.9, 0.9), decay=0.9, hall=0.5, delay=0.3, click=0.15)

    drop_melody = [
        (0, 81, 1.5), (1.5, 83, 0.5), (2, 81, 1.0), (3, 78, 1.0),
        (4, 86, 1.5), (5.5, 85, 0.5), (6, 83, 1.0), (7, 81, 1.0),
        (8, 83, 1.5), (9.5, 81, 0.5), (10, 78, 1.0), (11, 76, 1.0),
        (12, 76, 3.0),
    ]
    for beat, m, beats in drop_melody:
        s.lead(24.0 + beat * 0.5, m, beats, 0.9, p=-0.1)
    s.glass(29.5, 95, 0.8, 0.5, decay=1.2, hall=0.4, delay=0.35, click=0.45)
    s.tick(29.5, 0.8, 6400.0, p=0.4)
    s.fx(31.0, ins.reverse_swell([71, 74, 78], 1.0, seed=90, bright=0.4), hall=0.2, gain=0.6)
    s.fx(31.0, ins.noise_riser(1.0, 500.0, 5000.0, seed=91), hall=0.2, gain=0.25)

    s.stab(32.0, [71, 74, 78], 0.65, decay=1.4)
    s.shimmer(32.0, 0.25, 2.5, 1.0)
    pluck_order = [0, 2, 1, 3, 2, 4, 3, 1]
    for bar in range(17, 21):
        t0 = bt(bar)
        s.kick(t0, 0.55)
        if bar == 20:
            s.kick(t0 + 1.0, 0.55)
            s.kick(t0 + 1.5, 0.6)
        for k in (1, 3):
            s.rim(t0 + k * 0.5, 0.45)
        for k in range(8):
            t = t0 + k * 0.25
            notes, _ = chord_at(t)
            tones = sorted(m + 12 for m in notes)
            s.pluck(t, tones[pluck_order[k]], 0.75 if k % 2 == 0 else 0.55, p=-0.3 if k % 2 else 0.3)
        for k in range(16):
            vel = 0.12 + (0.08 if k % 4 == 0 else 0.0)
            if bar == 20:
                vel += 0.25 * k / 15.0
                s.shaker(t0 + k * 0.125, 0.25 + 0.4 * k / 15.0)
            s.tick(t0 + k * 0.125, vel, 5000.0 if k % 2 else 4300.0, p=0.45 if k % 2 else -0.45, room=0.05)
        if bar < 20:
            for k in range(4):
                s.shaker(t0 + 0.25 + k * 0.5, 0.3)
    for t, m in ((35.0, 86), (36.0, 90), (37.0, 93)):
        s.glass(t, m, 0.75, 0.0, decay=1.4, hall=0.4, delay=0.3, click=0.45)
        s.tick(t, 0.55, 6400.0)
    s.tick(38.0, 1.0, 3600.0)
    s.glass(38.0, 88, 0.6, -0.2, decay=0.8, click=0.5)
    s.glass(38.0, 95, 0.5, 0.2, decay=0.8, click=0.5)
    s.snap(38.0, 0.45, 2400.0)
    s.fx(38.0, ins.noise_riser(2.0, 400.0, 7000.0, seed=100), hall=0.3, gain=0.3)

    s.kick(40.0, 0.6)
    s.stab(40.0, [71, 74, 78, 81], 0.7, decay=1.6)
    sweep = ins.noise_riser(1.17, 1800.0, 4200.0, seed=110, curve=1.0, q=1.2)
    sweep *= np.sin(np.pi * np.linspace(0, 1, sweep.shape[1])) ** 1.5
    pos = np.linspace(0.9, 0.0, sweep.shape[1])
    ang = (pos + 1.0) * 0.25 * np.pi
    mono = 0.5 * (sweep[0] + sweep[1])
    s.fx(40.0, np.stack([mono * np.cos(ang), mono * np.sin(ang)]) * 1.2, hall=0.5, gain=0.5)
    s.fx(41.0, ins.reverse_swell([74, 78, 81, 86], 1.0, seed=111, bright=0.4), hall=0.2, gain=0.55)

    s.thud(42.0, 0.8, decay=1.3, dur=3.6)
    s.kick(42.0, 0.9)
    s.stab(42.0, [74, 78, 81, 83, 88], 1.05, decay=2.6, spread=0.85, hall=0.5)
    s.shimmer(42.0, 0.6, 4.0, 2.0)
    for t, m in ((42.5, 90), (43.0, 93), (43.5, 98)):
        s.glass(t, m, 0.75, 0.0, decay=1.4, hall=0.45, delay=0.25, click=0.6)
    return s

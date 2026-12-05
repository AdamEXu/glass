# Promo score

Original 46.000 s score for the `@adamexu/glass` promo, built to the music brief and cue sheet in the promo treatment (`.specs/promo-treatment.md`, sections 2 and 6). Everything is synthesized in Python: no samples, no third-party audio.

## Rebuild

```sh
cd apps/promo/music
uv run python build.py
```

One command renders, mixes, masters, encodes and verifies. It exits non-zero if any check fails. Output goes to `out/` (gitignored):

| Path | What |
| --- | --- |
| `out/glass-promo-master.wav` | Master, 48 kHz, 24-bit, stereo, exactly 2,208,000 samples |
| `out/glass-promo-master.mp3` | Master, 320 kbps (ffmpeg, libmp3lame) |
| `out/stems/{drums,bass,pads,keys,fx}.wav` | Stems, 48 kHz 24-bit, pre master bus, at master gain |
| `out/verify/spectrogram.png` | Spectrogram with every cue frame overlaid |
| `out/verify/loudness.png` | Level over time with sections, cues and the silence window |
| `out/verify/onsets.png` | High band envelope around each hit, cue vs detected |
| `out/verify/verify.txt`, `verify.json` | All measurements and pass/fail checks |

The build is deterministic: every random source is seeded, and two runs produce byte-identical WAVs. It needs `ffmpeg` on the PATH for the MP3 and the ebur128 cross-check. `uv run python verify.py [wav]` re-runs only the checks.

## Grid

120 BPM, 4/4, 23 bars. One beat is 0.5 s = 30 frames at 60 fps = 24,000 samples. Frame `f` is sample `800 * f`. Key: D major (Lydian colour on G).

## Cue table

Every hit voice starts on the exact sample of its cue frame.

| Frame | Time (s) | Picture | Music |
| --- | --- | --- | --- |
| 0 | 0.00 | Word 1, lens moving | Dmaj9 pad, glass note F#5 |
| 60 | 1.00 | Word 2 | Glass note A5 |
| 120 | 2.00 | Word 3 | Glass note C#6 |
| 360 | 6.00 | Blur becomes glass | Reverse swell into an Asus glass stab, shimmer, tick |
| 480 | 8.00 | World goes dark | Groove in: kick, moving sub, snaps, hats, marimba; glass stab |
| 630 | 10.50 | Slider end stop | Wood knock, high glass ping (on the backbeat) |
| 780, 840, 900 | 13, 14, 15 | Colour lens grabs | Rising glass pings D6, E6, A6 with ticks |
| 1020 | 17.00 | Tab selection | Accented melody note, tick, shimmer |
| 1200, 1260, 1320 | 20, 21, 22 | Montage cuts | Build hits: stab, low knock, snap, growing shimmer |
| 1380 | 23.00 | Cut to paper | Everything, reverb tails included, cut with a 12 ms fade |
| 1380-1440 | 23-24 | Closed device | Digital silence |
| 1440 | 24.00 | Fold lands | The drop: low thud, kick, wide D chord, shimmer |
| 1770 | 29.50 | Strip selection | Glass ping B6, tick |
| 1920 | 32.00 | Code | Breakdown: soft Bm stab, pluck eighths begin |
| 2100, 2160, 2220 | 35, 36, 37 | Components appear | Glass pings D6, F#6, A6 |
| 2280 | 38.00 | Toggle on | Tick, glass pop, snap; lift begins |
| 2400 | 40.00 | End card | Soft G stab, airy sweep panned right to centre (the glass circle sliding in) |
| 2520 | 42.00 | Wordmark | Final hit: thud, kick, D6/9 glass chord, shimmer |
| 2550, 2580, 2610 | 42.5, 43, 43.5 | Lockup lines | Celesta notes F#6, A6, D7 |
| 2640 | 44.00 | Picture static | Chord ringing |
| 2760 | 46.00 | Out | Fade from 44.8 s to zero at the last sample |

## Arrangement

| Bars | Time (s) | Section | Chords |
| --- | --- | --- | --- |
| 1-2 | 0-4 | Intro: saw and air pads, three glass notes | D |
| 3-4 | 4-8 | Tick pulse, accent at 6.0, riser and reverse swell into bar 5 | G, Asus |
| 5-8 | 8-16 | Groove: kick, sub with glides, snaps, hats, marimba motif | D, Bm, G, Asus A |
| 9-10 | 16-20 | Groove plus glass lead melody, shaker | D, F#m |
| 11-12 | 20-23 | Build: four on the floor, snap roll to 16ths, noise riser, glass arpeggio | G, Asus |
| 12, beats 47-48 | 23-24 | Silence | |
| 13-16 | 24-32 | Drop: half time, widest stereo, lead, glass sparkles; bar 16 thins | D, Bm, G, Asus A |
| 17-20 | 32-40 | Breakdown: Karplus-Strong pluck eighths, rim, soft kick; lift in bar 20 | Bm, G, Em, Asus A |
| 21-23 | 40-46 | Resolution: end card, final hit at 42, chord rings out | G, D6/9 |

## Sound design

- Glass: additive struck-bar partials (1, 2.76, 5.40, 8.93, ...) with per-partial decay, an FM tine attack and a band-limited noise transient; left and right detuned slightly for shimmer.
- Pads: polyBLEP detuned saws through an automated low-pass, plus an additive "glass harmonica" layer with tremolo, vibrato and narrow-band breath noise.
- Sub: one mono line with portamento, sine plus a saturated harmonic layer, ducked by the kick.
- Plucks: Karplus-Strong with an all-pass fractional delay for exact tuning.
- Drums: pitched-sine kick with click, layered noise snaps, 808-style metallic hats, band-passed shakers, modal rim and knock, UI-style ticks.
- Space: generated stereo impulse responses (band-wise decay, early reflections, pre-delay) for a hall and a room, a tempo-synced ping-pong delay, mid/side width automation.
- Master: glue compression (2:1, about 2 dB), gentle EQ, a true-peak lookahead limiter at -1.5 dBTP, loudness set to -14 LUFS integrated, TPDF dither to 24-bit.

## Source

| File | Role |
| --- | --- |
| `score.py` | Cue sheet, sections, chords and every note and hit |
| `instruments.py` | Voices |
| `dsp.py` | Filters, oscillators, impulse responses, delay, compressor, limiter |
| `build.py` | Buses, sends, sidechain, the 23.0 s cut, stems, master, MP3 |
| `verify.py` | Measurements and plots |

## Interpretation notes

- The brief asks for no "trailer" risers and no heavy pumping. Risers here are quiet filtered-noise swells and reversed glass, each ending with a short breath before its hit; kick sidechain ducks the sub by up to 6 dB and the pads by about 3 dB.
- "Music out" at 23.0 s is a hard stop: dry voices and reverb and delay returns that started before 23.0 s are cut with a 12 ms fade, and the effects for the drop are run separately from 24.0 s so no earlier tail reappears.
- The final chord decays naturally, with a fade from 44.8 s so the file ends on exact zero at 46.000 s.

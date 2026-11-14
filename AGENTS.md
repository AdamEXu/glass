# Working on @adamexu/glass

`packages/glass` is the library, `apps/web` the site, docs, playground and the dev-only parity lab (`/lab`), `examples/` the consumer smoke tests. The public API is frozen in `docs/api.md`: change it only on purpose, and update that file in the same commit.

## Rendering rules

These come from measuring the glass in Chrome. Breaking one costs either the look or the frame rate, and usually silently.

- Never use `mix-blend-mode: plus-lighter`. It stalls the first touch of every browser process for ~350 ms. Additive light goes through a backdrop filter.
- Nothing between a glass element and the page may be a backdrop root: no group `opacity`, `filter`, `mask` or `clip-path` on an ancestor of glass. Under one, the filter reads nothing and draws its box opaque. Fade glass with `--glass-alpha` on its layers, fade the pieces around it individually.
- Keep filters static and move glass with transforms. Any attribute change on a filter redraws every filter on the page, and a filter holding `feImage`s that changes per frame is rebuilt per frame.
- Map images are gray only. Chrome colour-manages `feImage` inputs into the display profile, and only grays survive that unchanged. Never put data in coloured `feImage` or `feFlood` inputs.
- Every fitted colour step runs in sRGB: filters convert from the display space first and back at the end (`internal/srgb.tsx`, `engine/colorSpace.ts`). CSS blends happen in the display space, so translucent colours over glass that must match iOS go through `SrgbBlend`.
- The measured look (maps, materials, physics, springs, lens code) is not re-tuned by eye. A change to it needs a measurement against iOS.
- No query-parameter reads and no `window.__*` hooks in `packages/glass/src` (`scripts/check-no-debug.mjs` enforces it). Tests inject through `internal/testing.ts`.
- Global DOM ids carry the library's version suffix (`internal/ids.ts`), so two copies on one page never share a filter.

## Validating

- Look and colour checks run in real headed Google Chrome with the GPU on and the display's own colour profile. Playwright forces sRGB by default (`--force-color-profile=srgb`), which hid a real bug once: drop that default argument for checks.
- Score P3 screenshots only after converting them with their embedded ICC profile.
- Use `http://127.0.0.1:PORT`, not `localhost`: Chrome hangs on `localhost` on this machine.
- One perf measurement at a time on the machine. Pass counts are per presented frame; 120 Hz has room for about 105-110 Graphite passes.
- Never kill or restart a dev server you did not start.

## Content

- No Apple assets: no SF fonts, no SF Symbols tracings, no Apple images. No private Apple API names in code or comments: describe the behaviour instead.
- No personal data in fixtures, demos or docs.
- "Not affiliated with Apple" stays in the README and on the site.

## Code

- Zero comments by default. Keep only the non-obvious why: a workaround, an ordering constraint, a trap that looks safe to simplify.
- No em dashes anywhere.

# Working on @adamexu/glass

`packages/glass` is the library, `apps/web` the site, docs and research's harness pages, `examples/` the consumer smoke tests, `apps/web/registry` the shadcn wrappers. The public API is what `packages/glass/src/index.ts` exports, documented in `docs/api.md`: update that file in the same commit as any change to the exports.

## The library is research's

`packages/glass/src` is research's `web/ui` (glass repo), byte for byte. Never edit it here. A change to the library is made in research and copied over whole. `packages/glass/RESEARCH_DIFF.md` lists every difference (only `index.ts` is added) and every build-time and manifest change, and `pnpm check-research-parity` fails on any difference it does not list. Run it after copying research's ui in, and update RESEARCH_DIFF.md whenever `build.ts` or `package.json` changes what ships.

Research's own flags and debug hooks (`?nobake`, `?nowarm`, `window.__glassTime`, ...) ship with it; do not strip them here.

## Research's harness

Research's demos, fixtures and glass pages live in `apps/web/research` and are served from `apps/web/app/(research)` by `next dev` in `apps/web`, at research's own paths (`/tabbar`, `/app`, `/switch`, ...; research's home is `/research`). They are `page.dev.tsx` files, so the static site build leaves them out. They import from `@adamexu/glass`, which reads `packages/glass/dist`: rebuild it with `pnpm --filter @adamexu/glass build` (or `dev` to watch) after copying research's ui in.

## Scripts

- `pnpm --filter @adamexu/glass build` / `typecheck`: the package, one ESM file per module, workers bundled, Inter in `dist/fonts`.
- `pnpm check-research-parity`: `packages/glass/src` against research's `web/ui` in a sibling `../glass` checkout (`--research <path>` elsewhere).
- `pnpm test`: smoke tests of the built package (`packages/glass/test`): manifest paths and exports, files that modules and stylesheets refer to, and a server render of every exported component. Build first. A new component export needs a case in `ssr.test.mjs`.
- `pnpm lint:package`: publint (strict) and attw (ESM only) on the package.
- `pnpm tarball` then `pnpm examples` (`--only vite-react,electron`): packs the package to `.pack/glass.tgz` and builds every example against it.
- `pnpm build-registry` (`--check` to compare): regenerates `apps/web/public/r` from `apps/web/registry.json`. Commit the output.
- `pnpm check`: build, typecheck, test and the parity check.

## Rendering rules

These come from measuring the glass in Chrome. Breaking one costs either the look or the frame rate, and usually silently.

- Never use `mix-blend-mode: plus-lighter`. It stalls the first touch of every browser process for ~350 ms. Additive light goes through a backdrop filter.
- Nothing between a glass element and the page may be a backdrop root: no group `opacity`, `filter`, `mask` or `clip-path` on an ancestor of glass. Under one, the filter reads nothing and draws its box opaque. Fade glass with `--glass-alpha` on its layers, fade the pieces around it individually.
- Keep filters static and move glass with transforms. Any attribute change on a filter redraws every filter on the page, and a filter holding `feImage`s that changes per frame is rebuilt per frame.
- Map images are gray only. Chrome colour-manages `feImage` inputs into the display profile, and only grays survive that unchanged. Never put data in coloured `feImage` or `feFlood` inputs.
- Every fitted colour step runs in sRGB: filters convert from the display space first and back at the end (`SrgbFilter.tsx`, `engine/colorSpace.ts`). CSS blends happen in the display space, so translucent colours over glass that must match iOS go through `SrgbBlend`.
- The measured look (maps, materials, physics, springs, lens code) is not re-tuned by eye. A change to it needs a measurement against iOS, in research.

## Validating

- Look and colour checks run in real headed Google Chrome with the GPU on and the display's own colour profile. Playwright forces sRGB by default (`--force-color-profile=srgb`), which hid a real bug once: drop that default argument for checks.
- Score P3 screenshots only after converting them with their embedded ICC profile.
- Use `http://127.0.0.1:PORT`, not `localhost`: Chrome hangs on `localhost` on this machine.
- One perf measurement at a time on the machine. Pass counts are per presented frame; 120 Hz has room for about 105-110 Graphite passes.
- Never kill or restart a dev server you did not start.

## Content

- No Apple font files and no Apple images. Some built-in glyphs are traced from or drawn to match SF Symbols (`PadBars.tsx`, `PadEdit.tsx`, `sheet/icons.tsx`, and others listed in `packages/glass/LICENSE`). They stay exactly as they are, by the owner's decision: never describe them as Lucide or MIT, and do not add new tracings. Keep `packages/glass/LICENSE` accurate when a glyph changes.
- No private Apple API names in code or comments: describe the behaviour instead.
- No personal data in fixtures, demos or docs.
- "Not affiliated with Apple" stays in the README and on the site.

## Code

- Zero comments by default. Keep only the non-obvious why: a workaround, an ordering constraint, a trap that looks safe to simplify.
- No em dashes anywhere.

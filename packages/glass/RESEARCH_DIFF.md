# Differences from research

`packages/glass/src` is research's `web/ui` (glass repo), byte for byte. Every file that differs is listed in the table below, and `scripts/check-research-parity.mjs` fails on any difference the table does not list, and on any row that no longer matches a real difference.

## Source differences

| File | Change | What | Why |
| --- | --- | --- | --- |
| `index.ts` | added | Re-exports research's public components, hooks, props types and the support values research's app imports, under their research names. `navigation/NavigationStack`'s `NavigationLink` is exported as `NavigationStackLink`. | A package needs one entry point. Research has none because its app deep-imports `@/ui/...`. `list/List` and `navigation/NavigationStack` both export a `NavigationLink` (different components), and one entry point cannot hold both under one name. The List row keeps the name. |
| `segmented/SegmentedPicker.tsx` | modified | The copy of the titles inside the lens bends with the lens's field (`setLensField` on the copy filter), the rim fades with the glass, and icon titles get `data-icon`. | After a lift-off the copy kept its full refraction for ~0.5 s while the labels came back, so titles and icons stayed warped under a lens that had already settled. |
| `segmented/lens.ts` | modified | `copyFilterUrl` registers its displacement maps with `setLensField`. | So the copy's field can follow the lens's strength. |
| `segmented/physics.ts` | modified | Once the lens is let go, its field strength eases (over ~30 ms) from the lift to the lift squared, and back on a re-grab. | The refraction is gone ~0.2 s after release, as on iOS, instead of trailing the drop spring's tail. |
| `segmented/segmented.css` | modified | An icon title is a flex box centering its SVG. | Inline on the text's baseline, icons sat above the segment's middle. |
| `pickers/ColorPicker.tsx` | modified | The color sheet's slider thumb is a hollow white ring at rest; under a finger it grows (~70 ms) into a round refracting lens (`pickers/colorLens.ts`) that follows the finger 1:1 and shrinks back to the ring in ~0.2 s. A touch anywhere on the track jumps the value there. | It matched native iOS poorly: the lens was a drawn imitation that swapped in instantly, the ring was filled with the opaque color, only the thumb took a touch and the drag slipped behind the finger. |
| `pickers/colorLens.ts` | added | The held thumb's backdrop filter: a rim-mirror displacement field on a 60 pt circle, with the Slider's gain and shadow (`thumbFilter`, `thumbGainImage`, `thumbShadeImage`). | Real refraction of the track and sheet, as in an iOS Notes recording, instead of a painted gradient. |
| `pickers/metrics.ts` | modified | `COLOR.lens` is one 60 pt diameter, with `lensRim`, `lift` timings and the 3 pt `ring` the thumb's stroke is drawn with; `thumbReach` and `gate` are gone. | Measured from a 60 fps device recording: the lens is 1.78x the track, the ring stroke 3 pt. |
| `pickers/pickers.css` | modified | `.color-thumb` has no fill and a 3 pt stroke; `.color-lens` layers replace `.color-thumb-lens`. | Follows the ColorPicker change above. |

No research file is modified. research `web/ui` imports nothing from outside `web/ui` except `react`, `react-dom` and `lucide-react`, so nothing else was copied in.

## Build-time differences (dist only)

These are made by `build.ts` when it writes `dist`. They never touch `src`.

| Where | What | Why |
| --- | --- | --- |
| every `.ts`/`.tsx` | Compiled one file to one `.js` file (esbuild transform, JSX automatic, ES2022). Relative specifiers get their extension: `../material` becomes `../material/index.js`, `./lens.worker.ts` in `new URL(...)` becomes `./lens.worker.js`. | Keeps research's module graph, so `new Worker(new URL("./lens.worker.js", import.meta.url), { type: "module" })`, the CSS side-effect imports and the JSON imports resolve in consumers' bundlers. webpack requires fully specified ESM imports inside a `"type": "module"` package. |
| `*.worker.ts` | Each worker is bundled into one self-contained ESM file. | The lens workers (`switch`, `slider`, `segmented`, `tabview`) import `./lens`, which spawns the same worker. That cycle hangs Turbopack's production build (`next build` never leaves "Creating an optimized production build"). A bundled worker has no import back into its spawner. |
| every `.css` with `url("/fonts/...")` | Rewritten to the relative path of `dist/fonts/...`. The eight Inter files (`fonts/`, identical to research's `web/public/fonts`) are copied to `dist/fonts`, with Inter's license (`fonts/OFL.txt`, not in research). | Research serves Inter from its app's `/fonts/`. A package cannot assume the consumer serves that path, so it ships the files and the bundler emits them. |
| `.d.ts` | CSS side-effect imports are dropped and relative specifiers get `.js`. | tsc keeps `import "./x.css"` in declarations, which does not resolve for type checkers; extensionless specifiers fail under `node16` resolution. |

## Package manifest

- `lucide-react` 1.81.0 (bumped from research's 1.66.0) is a dependency, because research ui imports it for some of its glyphs.
- `sideEffects: ["**/*.css"]`: modules import their own CSS.
- Exports: `.`, `./*.css` (each component's own stylesheet, e.g. `@adamexu/glass/tabview/tabview.css`, which research's fixtures import directly) and `./package.json`. The old `./styles.css` and `./worker.js` exports are gone: components import their own CSS and spawn their own workers, as in research.

## Research's app in apps/web (dev only)

`apps/web/research/{demos,fixtures,glass}` and `apps/web/app/(research)` are research's `web/demos`, `web/fixtures`, `web/glass` and `web/app`, served by `next dev` at the same paths as research (`/tabbar`, `/app`, `/switch`, ...), so both can be compared URL for URL. What differs from research:

- Imports from `@/ui/...` read from `@adamexu/glass`; `@/ui/tabview/tabview.css` reads `@adamexu/glass/tabview/tabview.css`. `navigation/NavigationStack`'s `NavigationLink` is imported as `NavigationStackLink as NavigationLink`. No other line changes.
- `page.tsx` files are `page.dev.tsx`, so the static site build leaves them out. Research's `/` (its Home) is at `/research`, because the site owns `/`. `manifest.ts` and `favicon.ico` are not copied.
- Research's root layout is `app/(research)/layout.dev.tsx`, a nested layout: apps/web owns `<html>`, so the Geist variables are set on `:root` from a `<style>`, and apps/web's `--font-inter` is reset so `segmented.css` and `slider.css` fall back to `Inter` as in research.
- `apps/web/tsconfig.json` maps `@/demos/*`, `@/fixtures/*` and `@/glass/*` to `research/`. The backdrops research's fixtures use that apps/web lacked are added to `public/backdrops` (the existing ones are identical); the unused `probe/` folder is not.

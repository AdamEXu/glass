# @adamexu/glass

Liquid Glass for React, rendered with SVG backdrop filters fitted to measurements of iOS.

Works in Chromium browsers (Chrome, Edge, Android Chrome, Electron). Firefox and Safari get a frosted CSS fallback with the same layout and press behaviour.

```sh
npm install @adamexu/glass
```

```tsx
import "@adamexu/glass/styles.css";
import { Button, GlassProvider, Switch } from "@adamexu/glass";

export function App() {
  return (
    <GlassProvider>
      <Button variant="glassProminent">Continue</Button>
      <Switch defaultChecked>Wi-Fi</Switch>
    </GlassProvider>
  );
}
```

No bundler configuration is needed: the package is ESM with types, every component is a client component (`"use client"`), and unused components are tree-shaken. React 19 or newer.

## Content Security Policy

Glass maps are built in a Web Worker started from an inline `blob:` URL and drawn as `data:` images inside SVG filters. A strict policy needs:

- `img-src data:` for the maps.
- `worker-src blob:`, or serve `node_modules/@adamexu/glass/dist/worker.js` (also exported as `@adamexu/glass/worker.js`) from your own origin and pass its URL: `<GlassProvider workerUrl="/glass-worker.js">`.

If no worker can start, maps are built on the main thread instead: glass still renders, first paints are slower.

## Docs

The full API is in [docs/api.md](https://github.com/AdamEXu/glass/blob/main/docs/api.md).

Not affiliated with Apple. MIT licensed; see LICENSE for the Lucide (ISC) notice covering the built-in navigation and tab bar glyphs.

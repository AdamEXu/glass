# @adamexu/glass

Liquid Glass for React, rendered with SVG backdrop filters fitted to measurements of iOS. The components follow SwiftUI's names and arguments: `GlassEffect`, `GlassEffectContainer`, `Button`, `Toggle`, `Slider`, `SegmentedPicker`, `TabView`, `NavigationStack`, `List`, `Menu`, `Sheet`, `Alert` and more.

Chromium only: Chrome, Edge, Arc, Brave, Opera, Android Chrome and Electron. The glass is SVG filters used as `backdrop-filter`, which only Chromium renders. Other browsers, including Safari, Firefox and every browser on iOS, are not supported, and there is no fallback.

```sh
npm install @adamexu/glass
```

```tsx
"use client";

import { Button, GlassEffect, GlassProvider, Tab, TabView, Toggle } from "@adamexu/glass";
import { House, Settings } from "lucide-react";
import { useState } from "react";

export function App() {
  const [tab, setTab] = useState("home");
  const [wifi, setWifi] = useState(true);
  return (
    <GlassProvider scheme="light" tintAmount={0.5}>
      <div style={{ position: "fixed", inset: 0 }}>
        <TabView selection={tab} onSelectionChange={setTab}>
          <Tab value="home" title="Home" icon={<House size={24} strokeWidth={2} />}>
            <Toggle isOn={wifi} onChange={setWifi}>
              Wi-Fi
            </Toggle>
            <Button buttonStyle="glassProminent">Continue</Button>
            <GlassEffect glass={{ variant: "regular", interactive: true }} shape={{ type: "capsule" }} width={220} height={60}>
              Liquid Glass
            </GlassEffect>
          </Tab>
          <Tab value="settings" title="Settings" icon={<Settings size={24} strokeWidth={2} />}>
            Settings
          </Tab>
        </TabView>
      </div>
    </GlassProvider>
  );
}
```

`GlassEffect` is SwiftUI's `.glassEffect(_:in:)` on a fixed-size frame: `width` and `height` are required, in CSS pixels.

## Bundling

The package is ESM with types, one file per module, for React 19 or newer. Client components carry `"use client"`.

- Components import their own CSS. There is no stylesheet to import; each one is also reachable as `@adamexu/glass/<dir>/<file>.css`.
- Glass maps and lenses are built in Web Workers that components start with `new Worker(new URL("./x.worker.js", import.meta.url), { type: "module" })`. Vite, webpack 5 and Turbopack (Next.js) emit them with no configuration. With Vite, keep the package out of dependency pre-bundling so the workers resolve in dev: `optimizeDeps: { exclude: ["@adamexu/glass"] }`.
- The Inter font files ship in `dist/fonts` and are referenced from the CSS, so the bundler emits them. Inter is under the SIL Open Font License 1.1 (`dist/fonts/OFL.txt`).

Under a Content Security Policy, the workers load from your own origin (`worker-src 'self'`) and the maps are drawn as `data:` images (`img-src data:`).

## Docs

The full API is in [docs/api.md](https://github.com/AdamEXu/glass/blob/main/docs/api.md).

## License

MIT, except for third-party material, all listed in LICENSE:

- Inter is under the SIL Open Font License 1.1.
- Some built-in glyphs are Lucide's, under ISC and, for those from Feather, MIT. Others are drawn to match the symbols iOS draws, some traced from SF Symbols. Those designs are Apple's and the MIT license does not cover them.

Not affiliated with Apple.

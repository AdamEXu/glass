import type { Metadata } from "next";
import NextLink from "next/link";
import { REGISTRY_URL } from "@/site/config";
import { DocPager } from "@/site/docs/DocPager";
import { DocHeader } from "@/site/docs/ui";
import { CodeBlock } from "@/site/ui/CodeBlock";

export const metadata: Metadata = {
  title: "Getting started",
  description: "Install @adamexu/glass, add the provider, and set it up for Next, Vite or Electron.",
  alternates: { canonical: "/docs" },
};

const NEXT_LAYOUT = `// app/layout.tsx
import { GlassProvider } from "@adamexu/glass";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <GlassProvider>{children}</GlassProvider>
      </body>
    </html>
  );
}`;

const NEXT_PAGE = `// app/page.tsx
import { Button, GlassEffect } from "@adamexu/glass";

export default function Page() {
  return (
    <main>
      <GlassEffect width={260} height={80}>Hello</GlassEffect>
      <Button buttonStyle="glassProminent">Continue</Button>
    </main>
  );
}`;

const VITE = `// main.tsx
import { GlassProvider } from "@adamexu/glass";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <GlassProvider>
    <App />
  </GlassProvider>,
);`;

const VITE_CONFIG = `// vite.config.ts
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ["@adamexu/glass"] },
});`;

const ELECTRON_CSP = `<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; img-src 'self' data:; worker-src 'self'"
/>`;

const DARK = `<GlassProvider scheme={dark ? "dark" : "light"} tintAmount={0.5}>`;

export default function GettingStarted() {
  return (
    <>
      <article className="doc">
        <DocHeader
          title="Getting started"
          summary="One package, ESM with types. Every component is a client component and unused ones are tree-shaken. React 19 or newer; no bundler plugins."
        />

        <h2>Install</h2>
        <CodeBlock label="terminal" code="npm i @adamexu/glass" />
        <p>
          Wrap your app in a <code>GlassProvider</code>. Each component imports its own stylesheet, so there is nothing else to import. Glass outside a
          provider still works with the defaults: the light scheme at iOS&apos;s default tint amount of 50%.
        </p>

        <h2>Next.js</h2>
        <p>The provider is a client component, so it can sit straight in a server layout.</p>
        <CodeBlock code={NEXT_LAYOUT} />
        <CodeBlock code={NEXT_PAGE} />
        <p>
          The server render draws no glass, only its box and content: the glass&apos;s maps are built in the browser after it mounts, so markup always
          matches. Turbopack and webpack both work as is.
        </p>

        <h2>Vite</h2>
        <CodeBlock code={VITE} />
        <p>
          Workers are started with <code>new URL(&quot;./x.worker.js&quot;, import.meta.url)</code>, which Vite, webpack and Turbopack all emit as files of
          your own origin. In <code>vite dev</code>, keep the package out of pre-bundling so those URLs resolve:
        </p>
        <CodeBlock code={VITE_CONFIG} />

        <h2>Appearance</h2>
        <p>
          The provider does not read the system appearance. Pass the scheme your app uses, and the tint amount if you offer the setting (0 is most clear, 1 most
          tinted):
        </p>
        <CodeBlock code={DARK} />

        <h2>Electron</h2>
        <p>
          Electron ships Chromium, so every user gets the real glass, which makes it a great fit for desktop apps. A renderer with a CSP meta needs data
          images and same-origin workers:
        </p>
        <CodeBlock code={ELECTRON_CSP} />
        <p>The repository has a working Electron example.</p>

        <h2>Content Security Policy</h2>
        <ul>
          <li>
            Maps are drawn as <code>data:</code> images inside SVG filters: allow <code>img-src data:</code>.
          </li>
          <li>
            Maps are built in module workers that your bundler emits next to your scripts: allow <code>worker-src &apos;self&apos;</code>.
          </li>
          <li>When no worker can start, maps are built on the main thread. The glass is identical; first paints are slower.</li>
        </ul>

        <h2>shadcn/ui</h2>
        <p>
          The registry has thin wrappers that take your theme tokens: a <code>glass</code> base item (a provider that follows the <code>.dark</code> class,
          and the font and focus ring mapped to your theme) and one item per component.
        </p>
        <CodeBlock label="terminal" code={`npx shadcn@latest add ${REGISTRY_URL}/glass-button.json`} />
        <p>
          Items: glass-button, glass-switch, glass-slider, glass-segmented-control, glass-progress, glass-alert-dialog, glass-dropdown-menu, glass-popover,
          glass-sheet, glass-tab-view, glass-card.
        </p>

        <h2>Fonts</h2>
        <p>
          Inter ships with the package. The components&apos; stylesheets load the weights they use from the package itself, so the text in controls, bars and
          lists matches iOS&apos;s metrics without any setup. Inter is under the <a href="/fonts/OFL.txt">SIL Open Font License 1.1</a>, which ships beside the
          fonts.
        </p>

        <h2>Browser support</h2>
        <p>
          The glass is made of SVG filters in <code>backdrop-filter</code>, which only Chromium renders: Chrome, Edge, Arc, Brave, Opera, Android Chrome, and
          Electron. It is built and checked against Chrome. Other browsers, including Safari, Firefox and every browser on iOS, are not supported, and there is no
          fallback.
        </p>

        <h2>Rules that keep it fast</h2>
        <ul>
          <li>
            Never put <code>opacity</code>, <code>filter</code>, <code>mask</code>, <code>clip-path</code> or <code>backdrop-filter</code> on an ancestor of
            glass. It cuts the glass off from the page. Fade glass with <code>--glass-alpha</code> on the glass itself instead.
          </li>
          <li>Move glass with transforms, and keep the backdrop static behind glass that does not move.</li>
          <li>
            A live glass costs about 65 of the roughly 110 render passes Chrome fits in a 120 Hz frame. Glass that scrolls with the page can share filters
            inside a <NextLink href="/docs/glass-group">GlassGroup</NextLink>.
          </li>
        </ul>
      </article>
      <DocPager slug="" />
    </>
  );
}

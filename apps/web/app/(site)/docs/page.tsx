import type { Metadata } from "next";
import NextLink from "next/link";
import { REGISTRY_URL } from "@/site/config";
import { DocPager } from "@/site/docs/DocPager";
import { DocHeader, Note } from "@/site/docs/ui";
import { CodeBlock } from "@/site/ui/CodeBlock";

export const metadata: Metadata = {
  title: "Getting started",
  description: "Install @adamexu/glass, add the provider, and set it up for Next, Vite or Electron.",
  alternates: { canonical: "/docs" },
};

const NEXT_LAYOUT = `// app/layout.tsx
import "@adamexu/glass/styles.css";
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
import { Button, Glass } from "@adamexu/glass";

export default function Page() {
  return (
    <main>
      <Glass width={260} height={80}>Hello</Glass>
      <Button variant="glassProminent">Continue</Button>
    </main>
  );
}`;

const VITE = `// main.tsx
import "@adamexu/glass/styles.css";
import { GlassProvider } from "@adamexu/glass";
import workerUrl from "@adamexu/glass/worker.js?url";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <GlassProvider workerUrl={workerUrl}>
    <App />
  </GlassProvider>,
);`;

const ELECTRON_CSP = `<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; img-src 'self' data:; worker-src 'self' blob:"
/>`;

const FONT = `:root {
  --glass-font: "Inter", system-ui, sans-serif;
}`;

export default function GettingStarted() {
  return (
    <>
      <article className="doc">
        <DocHeader
          title="Getting started"
          summary="One package, ESM with types. Every component is a client component and unused ones are tree-shaken. React 19 or newer; no bundler configuration."
        />

        <h2>Install</h2>
        <CodeBlock label="terminal" code="npm i @adamexu/glass" />
        <p>
          Import the stylesheet once and wrap your app in a <code>GlassProvider</code>. Glass outside a provider still works with the defaults: it follows the
          system appearance at iOS&apos;s default tint amount of 50%.
        </p>

        <h2>Next.js</h2>
        <p>The provider is a client component, so it can sit straight in a server layout.</p>
        <CodeBlock code={NEXT_LAYOUT} />
        <CodeBlock code={NEXT_PAGE} />
        <p>
          The server render and the hydrating render draw no glass, only its box and content, so markup always matches. The glass appears right after
          hydration. Turbopack and webpack both work as is.
        </p>

        <h2>Vite</h2>
        <CodeBlock code={VITE} />
        <p>
          Passing <code>workerUrl</code> is optional. It serves the map worker from your own origin, which is what a strict Content Security Policy needs.
        </p>

        <h2>Electron</h2>
        <p>
          Electron ships Chromium, so every user gets the real glass, which makes it a great fit for desktop apps. A renderer loaded from{" "}
          <code>file://</code> with a CSP meta works once the policy lets the inline worker start:
        </p>
        <CodeBlock code={ELECTRON_CSP} />
        <p>
          Or keep <code>worker-src &apos;self&apos;</code> and pass <code>workerUrl</code> as in the Vite setup. The repository has a working Electron
          example.
        </p>

        <h2>Content Security Policy</h2>
        <ul>
          <li>
            Maps are drawn as <code>data:</code> images inside SVG filters: allow <code>img-src data:</code>.
          </li>
          <li>
            Maps are built in workers started from an inline <code>blob:</code> URL: allow <code>worker-src blob:</code>, or serve{" "}
            <code>@adamexu/glass/worker.js</code> (also at <code>node_modules/@adamexu/glass/dist/worker.js</code>) and pass its URL as{" "}
            <code>workerUrl</code>.
          </li>
          <li>When no worker can start, maps are built on the main thread. The glass is identical, first paints are slower, and Chrome logs one violation.</li>
        </ul>

        <h2>shadcn/ui</h2>
        <p>
          The registry has thin wrappers that take your theme tokens: a <code>glass</code> base item (the stylesheet, a provider that follows the{" "}
          <code>.dark</code> class, and the font and focus ring mapped to your theme) and one item per component.
        </p>
        <CodeBlock label="terminal" code={`npx shadcn@latest add ${REGISTRY_URL}/glass-button.json`} />
        <p>
          Items: glass-button, glass-switch, glass-slider, glass-segmented-control, glass-progress, glass-alert-dialog, glass-dropdown-menu, glass-popover,
          glass-sheet, glass-tab-view, glass-card.
        </p>

        <h2>Fonts</h2>
        <p>Fonts are not bundled. Text inside glass uses this variable, which falls back to Inter and then the system font:</p>
        <CodeBlock code={FONT} />

        <h2>Browser support</h2>
        <p>
          The glass renders in Chromium browsers: Chrome, Edge, Arc, Brave, Opera, Android Chrome, and Electron. Firefox and Safari, and every browser on iOS,
          get a frosted CSS fallback with the same layout, press and motion. <code>isGlassSupported()</code> tells you which one you got.
        </p>
        <Note>
          Under <code>prefers-reduced-transparency</code> glass draws as an opaque material in every browser. Under <code>prefers-reduced-motion</code> presses
          neither scale nor lean, and controls settle at once.
        </Note>

        <h2>Rules that keep it fast</h2>
        <ul>
          <li>
            Never put <code>opacity</code>, <code>filter</code>, <code>mask</code>, <code>clip-path</code> or <code>backdrop-filter</code> on an ancestor of
            glass. It cuts the glass off from the page. Fade glass with <code>--glass-alpha</code> instead. Development builds warn about it.
          </li>
          <li>Move glass with transforms, and keep the backdrop static behind glass that does not move.</li>
          <li>
            A live glass costs 65 to 95 of the roughly 110 render passes Chrome fits in a 120 Hz frame. Glass that scrolls with its backdrop is free inside a{" "}
            <NextLink href="/docs/glass-surface">GlassSurface</NextLink>.
          </li>
        </ul>
      </article>
      <DocPager slug="" />
    </>
  );
}

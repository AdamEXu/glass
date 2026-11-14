"use client";

import { Button, GlassProvider, Slider, Switch } from "@adamexu/glass";
import { useState } from "react";
import { useTheme } from "../../theme";
import { CodeBlock } from "../../ui/CodeBlock";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";

export default function GlassProviderDoc() {
  const { scheme } = useTheme();
  const [amount, setAmount] = useState(0.5);
  return (
    <article className="doc">
      <DocHeader
        title="GlassProvider"
        summary="Settings for every glass inside it: the colour scheme, the tint amount, the idiom, what to draw outside Chromium, and where the map worker comes from. Glass outside any provider uses the defaults."
        importLine={`import { GlassProvider } from "@adamexu/glass";`}
      />

      <h2>Setup</h2>
      <p>Import the stylesheet once and wrap the app. Every prop is optional.</p>
      <CodeBlock
        code={`import "@adamexu/glass/styles.css";
import { GlassProvider } from "@adamexu/glass";

export function App({ children }) {
  return <GlassProvider>{children}</GlassProvider>;
}`}
      />

      <h2>Tint amount</h2>
      <p>
        The iOS setting under Liquid Glass: 0 is clear, 1 is tinted, and 0.5 is the iOS default. Drag the slider to change it for the glass below.
      </p>
      <Example
        code={`const [amount, setAmount] = useState(0.5);

<Slider aria-label="Tint amount" value={amount} onValueChange={setAmount} />
<GlassProvider tintAmount={amount}>
  <Button variant="glass">Cancel</Button>
  <Button variant="glassProminent" tint="#ff5a1f">Continue</Button>
  <Switch defaultChecked aria-label="Example" />
</GlassProvider>`}
      >
        <div className="doc-stack">
          <Slider aria-label="Tint amount" value={amount} onValueChange={setAmount} />
          <span className="doc-readout">tintAmount = {amount.toFixed(2)}</span>
        </div>
        <GlassProvider scheme={scheme} tintAmount={amount}>
          <div className="example__row">
            <Button variant="glass">Cancel</Button>
            <Button variant="glassProminent" tint="#ff5a1f">
              Continue
            </Button>
            <Switch defaultChecked aria-label="Example" />
          </div>
        </GlassProvider>
      </Example>
      <Note>A provider does not read the one above it: each sets every setting, with the defaults for the props left out.</Note>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "scheme", type: '"system" | "light" | "dark"', default: '"system"', description: "The colour scheme glass draws for. system follows prefers-color-scheme." },
          { name: "tintAmount", type: "number", default: "0.5", description: "0 (clear) to 1 (tinted). 0.5 is the iOS default." },
          { name: "idiom", type: '"auto" | "phone" | "pad"', default: '"auto"', description: "Phone or iPad layout and motion. auto: a window under 668 px wide is a phone." },
          {
            name: "fallback",
            type: '"frost" | "none"',
            default: '"frost"',
            description: "What non-Chromium browsers draw. frost is a frosted CSS material; none keeps the layout, content and press but draws no material.",
          },
          { name: "workerUrl", type: "string", description: "Serve the map worker from this URL instead of an inline Blob, for a strict Content Security Policy." },
          { name: "children", type: "ReactNode", description: "Everything that uses these settings." },
        ]}
      />

      <h2>Content Security Policy</h2>
      <p>
        Glass maps are built in a Web Worker started from an inline <code>blob:</code> URL and drawn as <code>data:</code> images inside SVG filters. A strict
        policy needs:
      </p>
      <ul>
        <li>
          <code>img-src data:</code> for the maps.
        </li>
        <li>
          <code>worker-src blob:</code>, or serve the worker from your own origin and pass its URL as <code>workerUrl</code>.
        </li>
      </ul>
      <p>
        The worker ships as <code>@adamexu/glass/worker.js</code> (the same file is at <code>node_modules/@adamexu/glass/dist/worker.js</code>). Copy it into
        your public folder, or let the bundler give you its URL:
      </p>
      <CodeBlock label="Copied to public/" code={`<GlassProvider workerUrl="/glass-worker.js">`} />
      <CodeBlock
        label="Vite"
        code={`import workerUrl from "@adamexu/glass/worker.js?url";

<GlassProvider workerUrl={workerUrl}>`}
      />
      <p>
        When no worker can start, maps are built on the main thread: the glass is identical, first paints are slower, and Chrome logs one violation.
      </p>

      <h2>Browser support</h2>
      <ul>
        <li>Chromium browsers (Chrome, Edge, Android Chrome, Electron) draw glass. Others draw the fallback, with the same layout and press behaviour.</li>
        <li>The server render and the hydrating render draw no glass, only the same box and content. Glass, or its fallback, draws right after hydration, so markup always matches.</li>
        <li>
          Under <code>prefers-reduced-transparency: reduce</code>, glass draws as an opaque material in every browser.
        </li>
        <li>
          Under <code>prefers-reduced-motion: reduce</code>, presses neither scale nor lean (the light stays), containers apply changes at once, and controls settle at once.
        </li>
      </ul>

      <h2>SwiftUI</h2>
      <MappingTable rows={[["Settings > Liquid Glass > Tint Amount", "<GlassProvider tintAmount>"]]} />
    </article>
  );
}

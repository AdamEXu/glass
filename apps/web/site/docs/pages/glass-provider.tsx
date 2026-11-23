"use client";

import { Button, GlassProvider, Slider, Toggle, useGlassSettings } from "@adamexu/glass";
import { useState } from "react";
import { useTheme } from "../../theme";
import { CodeBlock } from "../../ui/CodeBlock";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";

function Settings() {
  const { scheme, tintAmount, idiom } = useGlassSettings();
  return <span className="doc-readout">{`{ scheme: "${scheme}", tintAmount: ${tintAmount}, idiom: "${idiom}" }`}</span>;
}

export default function GlassProviderDoc() {
  const { scheme } = useTheme();
  const [amount, setAmount] = useState(0.5);
  return (
    <article className="doc">
      <DocHeader
        title="GlassProvider"
        summary="Settings for every glass inside it: the colour scheme, the Liquid Glass tint amount and the device idiom. Glass outside any provider uses the defaults."
        importLine={`import { GlassProvider } from "@adamexu/glass";`}
      />

      <h2>Setup</h2>
      <p>
        Wrap the app. Every prop is optional. There is no stylesheet to import: each component imports its own CSS, and the Inter it draws with ships with the
        package.
      </p>
      <CodeBlock
        code={`import { GlassProvider } from "@adamexu/glass";

export function App({ children }) {
  return <GlassProvider>{children}</GlassProvider>;
}`}
      />

      <h2>Colour scheme</h2>
      <p>
        <code>scheme</code> is <code>light</code> or <code>dark</code>, and glass draws for it whatever the page around it does. It does not follow{" "}
        <code>prefers-color-scheme</code> by itself; to follow the system, pass it in:
      </p>
      <CodeBlock
        code={`const dark = useSyncExternalStore(
  (changed) => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  },
  () => matchMedia("(prefers-color-scheme: dark)").matches,
  () => false,
);

<GlassProvider scheme={dark ? "dark" : "light"}>{children}</GlassProvider>`}
      />

      <h2>Tint amount</h2>
      <p>
        The iOS setting under Liquid Glass: 0 is clear, 1 is tinted, and 0.5 is the iOS default. Drag the slider to change it for the glass below.
      </p>
      <Example
        code={`const [amount, setAmount] = useState(0.5);

<Slider aria-label="Tint amount" value={amount} onChange={setAmount} />
<GlassProvider scheme={scheme} tintAmount={amount}>
  <Button buttonStyle="glass">Cancel</Button>
  <Button buttonStyle="glassProminent" tint="#ff5a1f">Continue</Button>
  <Toggle aria-label="Example" defaultOn />
</GlassProvider>`}
      >
        <div className="doc-stack">
          <Slider aria-label="Tint amount" value={amount} onChange={setAmount} />
          <span className="doc-readout">tintAmount = {amount.toFixed(2)}</span>
        </div>
        <GlassProvider scheme={scheme} tintAmount={amount}>
          <div className="example__row">
            <Button buttonStyle="glass">Cancel</Button>
            <Button buttonStyle="glassProminent" tint="#ff5a1f">
              Continue
            </Button>
            <Toggle aria-label="Example" defaultOn />
          </div>
        </GlassProvider>
      </Example>
      <Note>A provider does not read the one above it: each sets every setting, with the defaults for the props left out. Pass the scheme again in a nested one.</Note>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "scheme", type: '"light" | "dark"', default: '"light"', description: "The colour scheme glass and controls draw for, as SwiftUI's preferredColorScheme." },
          { name: "tintAmount", type: "number", default: "0.5", description: "Settings > Liquid Glass > Tint Amount: 0 (most clear) to 1 (most tinted). 0.5 is the iOS default." },
          {
            name: "idiom",
            type: '"auto" | "phone" | "pad" | "duo"',
            default: '"auto"',
            description:
              "The device, for what differs by it: how far a finger can slide off a pressed button before release cancels, and NavigationStack's layout. auto: a window under 668 px wide is a phone, otherwise an iPad. Controls with an idiom prop of their own take that instead.",
          },
          { name: "children", type: "ReactNode", description: "Everything that uses these settings." },
        ]}
      />

      <h2>useGlassSettings</h2>
      <p>
        <code>useGlassSettings(): GlassSettings</code> returns the settings of the nearest provider, or the defaults outside one: an object with{" "}
        <code>scheme</code>, <code>tintAmount</code> and <code>idiom</code>. Use it to draw your own content to match the glass around it.
      </p>
      <Example
        backdrop="plain"
        code={`function Settings() {
  const { scheme, tintAmount, idiom } = useGlassSettings();
  return <span>{\`{ scheme: "\${scheme}", tintAmount: \${tintAmount}, idiom: "\${idiom}" }\`}</span>;
}`}
      >
        <Settings />
      </Example>

      <h2>Content Security Policy</h2>
      <p>
        Glass maps are built in Web Workers that the components start from their own module files, and drawn as <code>data:</code> images inside SVG
        filters. A strict policy needs:
      </p>
      <ul>
        <li>
          <code>img-src data:</code> for the maps.
        </li>
        <li>
          <code>worker-src &apos;self&apos;</code>, or wherever your bundler serves the worker files it emits next to the package&apos;s modules.
        </li>
      </ul>
      <p>When a worker cannot start, its maps are built on the main thread: the glass is identical, and first paints are slower.</p>

      <h2>Browser support</h2>
      <ul>
        <li>Glass is Chromium only: Chrome, Edge, Arc, Brave, Opera, Android Chrome and Electron. Other browsers are not supported, and there is no fallback.</li>
        <li>Glass draws on the client once its maps are built, so the server render and the hydrating render show the same box and content.</li>
      </ul>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Settings > Liquid Glass > Tint Amount", "<GlassProvider tintAmount>"],
          [".preferredColorScheme(.dark)", '<GlassProvider scheme="dark">'],
          ["@Environment(\\.colorScheme)", "useGlassSettings().scheme"],
        ]}
      />
    </article>
  );
}

"use client";

import { SegmentedPicker } from "@adamexu/glass";
import { useState } from "react";
import registry from "../../registry.json";
import { INSTALL, REGISTRY_URL } from "../config";
import { CodeBlock } from "../ui/CodeBlock";
import { SectionHead } from "../ui/SectionHead";

const USAGE = `import { Button, GlassEffect, GlassProvider } from "@adamexu/glass";

export function App() {
  return (
    <GlassProvider scheme="light">
      <GlassEffect shape={{ type: "capsule" }} width={240} height={72}>
        Hello
      </GlassEffect>
      <Button buttonStyle="glassProminent">Continue</Button>
    </GlassProvider>
  );
}`;

export function Install() {
  const [via, setVia] = useState<"npm" | "shadcn">("npm");
  const items = registry.items.filter((item) => item.name !== "glass");
  return (
    <section className="section" aria-labelledby="install-title" id="install">
      <div className="wrap split">
        <div>
          <SectionHead id="install-title" index="07" kicker="Install" title="One package. No config.">
            <p>ESM with types, every component a client component, unused ones tree-shaken. Works in Next, Vite and Electron as is. React 19 or newer.</p>
          </SectionHead>
          <SegmentedPicker
            aria-label="Install with"
            fixed
            className="install__tabs"
            segments={[
              { value: "npm", label: "npm" },
              { value: "shadcn", label: "shadcn" },
            ]}
            selection={via}
            onChange={setVia}
          />
        </div>
        <div className="install__code">
          {via === "npm" ? (
            <>
              <CodeBlock label="terminal" code={INSTALL} />
              <CodeBlock label="app.tsx" code={USAGE} />
            </>
          ) : (
            <>
              <CodeBlock label="terminal" code={`npx shadcn@latest add ${REGISTRY_URL}/glass-button.json`} />
              <div className="registry">
                <p className="registry__note">
                  Thin wrappers over the package that take your theme tokens. Each pulls in <span className="mono">glass</span>, which sets up the provider.
                </p>
                <ul>
                  {items.map((item) => (
                    <li key={item.name}>
                      <span className="mono">{item.name}</span>
                      <span>{item.description.split(";")[0].split(". ")[0]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

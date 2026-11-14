"use client";

import { SegmentedControl } from "@adamexu/glass";
import { useState } from "react";
import registry from "../../registry.json";
import { INSTALL, REGISTRY_URL } from "../config";
import { CodeBlock } from "../ui/CodeBlock";
import { SectionHead } from "../ui/SectionHead";

const USAGE = `import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, Button } from "@adamexu/glass";

export function App() {
  return (
    <GlassProvider>
      <Glass shape="capsule" width={240} height={72}>Hello</Glass>
      <Button variant="glassProminent">Continue</Button>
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
            <p>
              ESM with types, every component a client component, unused ones tree-shaken. Works in Next, Vite and Electron as is. React 19 or newer.
            </p>
          </SectionHead>
          <SegmentedControl
            aria-label="Install with"
            hug
            className="install__tabs"
            items={[
              { value: "npm", label: "npm" },
              { value: "shadcn", label: "shadcn" },
            ]}
            value={via}
            onValueChange={setVia}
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

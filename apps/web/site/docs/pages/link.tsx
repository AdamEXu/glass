"use client";

import { Label, Link, List, NavigationPage, NavigationStack, Section, Text } from "@adamexu/glass";
import { Star } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

function Handled() {
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <Example
      backdrop="plain"
      code={`const [opened, setOpened] = useState<string | null>(null);

<Link
  destination="/docs/sheet"
  openURL={(url) => {
    setOpened(url);
    return true;
  }}
>
  Open in place
</Link>`}
    >
      <div className="doc-alone">
        <div>
          <Link
            destination="/docs/sheet"
            openURL={(url) => {
              setOpened(url);
              return true;
            }}
          >
            Open in place
          </Link>
        </div>
        <span className="doc-readout">{opened ? `handled ${opened}` : "not opened yet"}</span>
      </div>
    </Example>
  );
}

function InList() {
  return (
    <Example
      backdrop="plain"
      code={`<NavigationStack
  root={
    <NavigationPage title="About">
      <List>
        <Section header="Link">
          <Link destination="/docs">
            <Text>Documentation</Text>
          </Link>
          <Link destination="/docs/button">
            <Label title="With an icon" icon={<Star size={20} />} />
          </Link>
          <Link destination="/docs" disabled>
            <Text>Disabled</Text>
          </Link>
        </Section>
      </List>
    </NavigationPage>
  }
/>`}
    >
      <Phone>
        <NavigationStack
          root={
            <NavigationPage title="About">
              <List>
                <Section header="Link">
                  <Link destination="/docs">
                    <Text>Documentation</Text>
                  </Link>
                  <Link destination="/docs/button">
                    <Label title="With an icon" icon={<Star size={20} />} />
                  </Link>
                  <Link destination="/docs" disabled>
                    <Text>Disabled</Text>
                  </Link>
                </Section>
              </List>
            </NavigationPage>
          }
        />
      </Phone>
    </Example>
  );
}

export default function LinkDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Link"
        summary="A real anchor in the accent colour. Pressed, it dims while held and opens on release, in a new tab unless you handle it. Flat, as on iOS: no glass."
        importLine={`import { Link } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <Example
        backdrop="plain"
        code={`<Link destination="/docs">Documentation</Link>
<Link destination="/docs/button" tint="#FF9500">Button docs</Link>
<Link destination="/docs" disabled>Unavailable</Link>`}
      >
        <div className="doc-alone">
          <div>
            <Link destination="/docs">Documentation</Link>
          </div>
          <div>
            <Link destination="/docs/button" tint="#FF9500">
              Button docs
            </Link>
          </div>
          <div>
            <Link destination="/docs" disabled>
              Unavailable
            </Link>
          </div>
        </div>
      </Example>

      <h2>Handling the open</h2>
      <p>
        By default a click opens <code>destination</code> in a new tab. <code>openURL</code> runs first: return <code>true</code> when you have handled it, as an
        app with its own router or an Electron shell would.
      </p>
      <Handled />

      <h2>In a List</h2>
      <p>In a List&apos;s row the whole row takes the press and opens on release, with no chevron; the title keeps its tint.</p>
      <InList />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "destination", type: "string", description: "Required. The URL; the anchor's href." },
          { name: "children", type: "ReactNode", description: "The title, or a Label. Drawn in the tint." },
          { name: "tint", type: "string", default: "accent blue", description: "The title's colour." },
          { name: "disabled", type: "boolean", default: "false", description: "The title at a quarter of its colour, no href, aria-disabled." },
          { name: "openURL", type: "(url: string) => boolean | void", description: "Runs on click; return true when you've handled it, else a new tab opens." },
          { name: "className, style", type: "string, CSSProperties", description: "On the anchor." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Link(title, destination:)", "<Link destination>title</Link>"],
          [".environment(\\.openURL, OpenURLAction { })", "openURL"],
          [".tint(c)", "tint={c}"],
          [".disabled(true)", "disabled"],
        ]}
      />
    </article>
  );
}

"use client";

import { Link } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Handled() {
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <Example
      code={`const [opened, setOpened] = useState<string | null>(null);

<Link
  href="/docs/sheet"
  onOpen={(href) => {
    setOpened(href);
    return true;
  }}
>
  Open in place
</Link>`}
    >
      <Link
        href="/docs/sheet"
        onOpen={(href) => {
          setOpened(href);
          return true;
        }}
      >
        Open in place
      </Link>
      <span className="doc-readout">{opened ? `handled ${opened}` : "not opened yet"}</span>
    </Example>
  );
}

export default function LinkDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Link"
        summary="A real anchor in the accent colour. Pressed, it dims a moment after the touch and fades back from the release. Flat, as on iOS: no glass."
        importLine={`import { Link } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <Example
        code={`<Link href="/docs">Documentation</Link>
<Link href="/docs/button" tint="#ff5a1f">Button docs</Link>
<Link href="/docs" disabled>Unavailable</Link>`}
      >
        <div className="example__row">
          <Link href="/docs">Documentation</Link>
          <Link href="/docs/button" tint="#ff5a1f">
            Button docs
          </Link>
          <Link href="/docs" disabled>
            Unavailable
          </Link>
        </div>
      </Example>

      <h2>Handling the open</h2>
      <p>
        <code>onOpen</code> runs on click. Return <code>true</code> when you have handled it and the browser doesn&apos;t follow the link, as an app with its own router
        or an Electron shell would.
      </p>
      <Handled />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "href", type: "string", description: "Required. Where it goes." },
          { name: "tint", type: "string", default: "accent blue", description: "The label colour." },
          { name: "disabled", type: "boolean", default: "false", description: "The label at a quarter of its colour, no href, aria-disabled." },
          { name: "onOpen", type: "(href: string) => boolean | void", description: "Runs on click; return true when you've handled it and the browser doesn't follow." },
          { name: "ref", type: "Ref<HTMLAnchorElement>", description: "The anchor." },
          { name: "...rest", type: "AnchorHTMLAttributes<HTMLAnchorElement>", description: "target, rel, onClick, aria-*." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Link(title, destination:)", "<Link href>"],
          [".environment(\\.openURL, OpenURLAction { })", "onOpen"],
        ]}
      />
    </article>
  );
}

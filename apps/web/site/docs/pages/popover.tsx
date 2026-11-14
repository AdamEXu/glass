"use client";

import { Button, Popover } from "@adamexu/glass";
import { useRef, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { PresentationPhone } from "./PresentationPhone";

const TEXT = { padding: 16, font: "400 17px/20.667px Inter, sans-serif", whiteSpace: "pre" } as const;

function Bubbles() {
  const about = useRef<HTMLSpanElement>(null);
  const below = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<"about" | "below" | null>(null);
  return (
    <Example
      code={`const about = useRef<HTMLSpanElement>(null);
const below = useRef<HTMLSpanElement>(null);
const [shown, setShown] = useState<"about" | "below" | null>(null);

<Button buttonStyle="glass" onClick={() => setShown("about")}>
  <span ref={about}>About</span>
</Button>
<Button buttonStyle="glass" onClick={() => setShown("below")}>
  <span ref={below}>Below</span>
</Button>

<Popover source={about} isPresented={shown === "about"} onDismiss={() => setShown(null)}>
  <div style={{ padding: 16, font: "400 17px/20.667px Inter", whiteSpace: "pre" }}>
    {"Sized to its content\\nAt least 68 x 68"}
  </div>
</Popover>
<Popover source={below} arrowEdge="top" isPresented={shown === "below"} onDismiss={() => setShown(null)}>
  <div style={{ padding: 16, font: "400 17px/20.667px Inter", whiteSpace: "pre" }}>
    Hello from a popover
  </div>
</Popover>`}
    >
      <PresentationPhone title="Library">
        <Button buttonStyle="glass" onClick={() => setShown("about")}>
          <span ref={about}>About</span>
        </Button>
        <Button buttonStyle="glass" onClick={() => setShown("below")}>
          <span ref={below}>Below</span>
        </Button>
        <Popover source={about} isPresented={shown === "about"} onDismiss={() => setShown(null)}>
          <div style={TEXT}>{"Sized to its content\nAt least 68 x 68"}</div>
        </Popover>
        <Popover source={below} arrowEdge="top" isPresented={shown === "below"} onDismiss={() => setShown(null)}>
          <div style={TEXT}>Hello from a popover</div>
        </Popover>
      </PresentationPhone>
    </Example>
  );
}

function AsSheet() {
  const source = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <Example
      code={`<Button buttonStyle="glass" onClick={() => setOpen(true)}>
  <span ref={source}>Details</span>
</Button>
<Popover source={source} compactAdaptation="sheet" isPresented={open} onDismiss={() => setOpen(false)}>
  <div style={{ padding: 16, font: "400 17px/20.667px Inter", whiteSpace: "pre" }}>
    A sheet on a phone, a bubble on an iPad
  </div>
</Popover>`}
    >
      <PresentationPhone title="Details" offset={4}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          <span ref={source}>Details</span>
        </Button>
        <Popover source={source} compactAdaptation="sheet" isPresented={open} onDismiss={() => setOpen(false)}>
          <div style={TEXT}>A sheet on a phone, a bubble on an iPad</div>
        </Popover>
      </PresentationPhone>
    </Example>
  );
}

export default function PopoverDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Popover"
        summary="A glass bubble sized to its content, with a tail pointing at its source."
        importLine={`import { Popover } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>
        By default it goes above the source, else below, else beside, wherever it fits. <code>arrowEdge</code> names the bubble&apos;s edge with the tail, as in
        SwiftUI: <code>top</code> puts the bubble below the source. A tap outside or Escape dismisses it.
      </p>
      <Bubbles />

      <h2>On a phone</h2>
      <p>
        On a phone (and the Duo&apos;s outer screen) a popover keeps its bubble by default. With <code>compactAdaptation=&quot;sheet&quot;</code> (or{" "}
        <code>automatic</code>) it shows its content in a large sheet instead. On an iPad window both are bubbles.
      </p>
      <AsSheet />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "children", type: "ReactNode", description: "Required. The content: measured unseen at its natural size, then shown in the bubble." },
          { name: "source", type: "RefObject<HTMLElement | null> | Frame", description: "What it points at: an element, or a box in the window's coordinates." },
          { name: "arrowEdge", type: '"top" | "bottom" | "leading" | "trailing"', description: "The bubble's edge with the tail, tried first. Unset: above, else below, else beside." },
          {
            name: "compactAdaptation",
            type: '"popover" | "none" | "sheet" | "automatic"',
            default: '"popover"',
            description: "On a phone or the Duo's outer screen: sheet or automatic show the content in a large sheet; popover and none keep the bubble.",
          },
          { name: "minTop", type: "number", description: "The highest a bubble beside its source may go, in window px (one under a status bar)." },
          { name: "isPresented", type: "boolean", description: "Required. Shown while true." },
          { name: "onDismiss", type: "() => void", description: "Runs on a tap outside or Escape: set isPresented back to false." },
          { name: "glass", type: "{ frostSize?: number; tableSize?: number }", description: "Fitting only: which measured sizes draw the glass." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The bubble is at least 68 x 68 and at most the window&apos;s room; it grows out of its tail. It portals to the root of its <code>PresentationRoot</code>, or{" "}
        <code>document.body</code>, takes focus when it opens (Tab stays inside) and gives it back when it closes. The demos sit in a{" "}
        <code>PresentationRoot</code> over their phone frame (see Alert). The glass targets Chromium.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".popover(isPresented:, arrowEdge:) { content }", "<Popover source isPresented onDismiss arrowEdge>"],
          [".presentationCompactAdaptation(.popover / .sheet)", 'compactAdaptation="popover" / "sheet"'],
        ]}
      />
    </article>
  );
}

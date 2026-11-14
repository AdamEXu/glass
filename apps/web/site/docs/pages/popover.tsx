"use client";

import { Button, Popover, Switch } from "@adamexu/glass";
import { Info } from "lucide-react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

export default function PopoverDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Popover"
        summary="A glass bubble sized to its content, with a tail pointing at its trigger or anchor."
        importLine={`import { Popover } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>
        By default it goes above the trigger, else below, else beside, wherever it fits. <code>placement</code> picks the side it tries first. A tap outside or
        Escape dismisses it.
      </p>
      <Example
        code={`<Popover aria-label="About" trigger={<Button icon={<Info />}>About</Button>}>
  <div style={{ display: "grid", gap: 6, padding: "18px 20px", maxWidth: 260 }}>
    <strong>Sized to its content</strong>
    <span>At least 68 x 68, at most the window's room.</span>
  </div>
</Popover>
<Popover aria-label="Settings" placement="bottom" trigger={<Button>Below</Button>}>
  <div style={{ padding: "14px 20px", width: 240 }}>
    <Switch defaultChecked>Show previews</Switch>
  </div>
</Popover>`}
      >
        <div className="example__row">
          <Popover aria-label="About" trigger={<Button icon={<Info size={18} strokeWidth={2.25} />}>About</Button>}>
            <div style={{ display: "grid", gap: 6, padding: "18px 20px", maxWidth: 260 }}>
              <strong>Sized to its content</strong>
              <span>At least 68 x 68, at most the window&apos;s room.</span>
            </div>
          </Popover>
          <Popover aria-label="Settings" placement="bottom" trigger={<Button>Below</Button>}>
            <div style={{ padding: "14px 20px", width: 240 }}>
              <Switch defaultChecked>Show previews</Switch>
            </div>
          </Popover>
        </div>
      </Example>

      <h2>On a phone</h2>
      <p>
        On a phone a popover keeps its bubble. With <code>compactAdaptation=&quot;sheet&quot;</code> it shows its content in a sheet instead. On a wide window both
        are bubbles; narrow the window below 668 px to see the sheet.
      </p>
      <Example
        code={`<Popover aria-label="Details" compactAdaptation="sheet" trigger={<Button>Details</Button>}>
  <div style={{ display: "grid", gap: 6, padding: "18px 20px", maxWidth: 260 }}>
    <strong>A sheet on a phone</strong>
    <span>A bubble everywhere else.</span>
  </div>
</Popover>`}
      >
        <Popover aria-label="Details" compactAdaptation="sheet" trigger={<Button>Details</Button>}>
          <div style={{ display: "grid", gap: 6, padding: "18px 20px", maxWidth: 260 }}>
            <strong>A sheet on a phone</strong>
            <span>A bubble everywhere else.</span>
          </div>
        </Popover>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "children", type: "ReactNode", description: "The content. Mounted once: unseen while closed (it sizes the bubble ahead of time), in the bubble while open." },
          { name: "trigger", type: "ReactElement", description: "Cloned: clicking it opens the popover, and it is what the popover points at." },
          { name: "anchor", type: "RefObject<HTMLElement | null> | { x; y; width; height }", description: "What it points at, when not the trigger: an element, or a box in the viewport." },
          { name: "placement", type: '"top" | "bottom" | "left" | "right"', description: "The side of the anchor it tries first. Default: above, else below, else beside." },
          { name: "compactAdaptation", type: '"popover" | "sheet"', default: '"popover"', description: "On a phone: keep the bubble, or show the content in a sheet." },
          { name: "aria-label", type: "string", description: "Names the bubble." },
          { name: "open", type: "boolean", description: "Controlled open state." },
          { name: "defaultOpen", type: "boolean", default: "false", description: "Initial open state when uncontrolled." },
          { name: "onOpenChange", type: "(open: boolean) => void", description: "Every change, controlled or not." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The bubble is at least 68 x 68 and at most the window&apos;s room. It portals to <code>document.body</code>, takes focus when it opens (Tab stays inside) and
        gives it back when it closes. Outside Chromium it draws the frosted fallback; under reduced motion it appears and goes at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".popover(isPresented:, arrowEdge: .top)", '<Popover placement="bottom" trigger> (arrowEdge names the bubble\'s side with the tail)'],
          [".presentationCompactAdaptation(.sheet)", 'compactAdaptation="sheet"'],
        ]}
      />
    </article>
  );
}

"use client";

import { Button, FullScreenCover, Sheet } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

const ROWS = ["Inbox", "Drafts", "Sent", "Archive", "Shared", "Starred", "Later", "Trash"];

function FormSheet() {
  const [open, setOpen] = useState(false);
  return (
    <Example
      code={`const [open, setOpen] = useState(false);

<Button onClick={() => setOpen(true)}>Edit profile</Button>
<Sheet open={open} onOpenChange={setOpen} sizing="form" dismissible={false} aria-label="Edit profile">
  <div style={{ padding: "24px 24px 40px", display: "grid", gap: 16 }}>
    <strong style={{ fontSize: 22 }}>Edit profile</strong>
    <span>No drag, tap outside or Escape closes this one.</span>
    <Button variant="glassProminent" onClick={() => setOpen(false)}>Done</Button>
  </div>
</Sheet>`}
    >
      <Button onClick={() => setOpen(true)}>Edit profile</Button>
      <Sheet open={open} onOpenChange={setOpen} sizing="form" dismissible={false} aria-label="Edit profile">
        <div style={{ padding: "24px 24px 40px", display: "grid", gap: 16 }}>
          <strong style={{ fontSize: 22 }}>Edit profile</strong>
          <span>No drag, tap outside or Escape closes this one.</span>
          <Button variant="glassProminent" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </Sheet>
    </Example>
  );
}

function Cover() {
  const [open, setOpen] = useState(false);
  return (
    <Example
      code={`const [open, setOpen] = useState(false);

<Button onClick={() => setOpen(true)}>Full screen</Button>
<FullScreenCover open={open} onOpenChange={setOpen} aria-label="Welcome">
  <div style={{ minHeight: "100%", display: "grid", placeContent: "center", gap: 16, textAlign: "center" }}>
    <strong style={{ fontSize: 28 }}>Welcome</strong>
    <Button variant="glassProminent" onClick={() => setOpen(false)}>Close</Button>
  </div>
</FullScreenCover>`}
    >
      <Button onClick={() => setOpen(true)}>Full screen</Button>
      <FullScreenCover open={open} onOpenChange={setOpen} aria-label="Welcome">
        <div style={{ minHeight: "100%", display: "grid", placeContent: "center", gap: 16, textAlign: "center" }}>
          <strong style={{ fontSize: 28 }}>Welcome</strong>
          <Button variant="glassProminent" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </FullScreenCover>
    </Example>
  );
}

export default function SheetDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Sheet"
        summary="A panel that slides up from the bottom and rests at detents. Below large it is glass; at large it is opaque and fills the width."
        importLine={`import { FullScreenCover, Sheet } from "@adamexu/glass";`}
      />

      <h2>Detents</h2>
      <p>
        A finger drives the sheet one to one, with a rubber band past the ends. A release picks the detent its speed projects to, or dismisses it past halfway
        down. A tap on the grabber goes to the next detent, and a mouse wheel pulls it like a finger. The glass to opaque change happens at the middle under a
        finger and on a spring otherwise.
      </p>
      <Example
        code={`const rows = ["Inbox", "Drafts", "Sent", "Archive", "Shared", "Starred", "Later", "Trash"];

<Sheet detents={["medium", "large"]} aria-label="Mailboxes" trigger={<Button>Open sheet</Button>}>
  <div style={{ padding: "8px 24px 40px" }}>
    <strong style={{ fontSize: 28 }}>Mailboxes</strong>
    {rows.map((row) => (
      <div key={row} style={{ height: 52, display: "flex", alignItems: "center" }}>{row}</div>
    ))}
  </div>
</Sheet>`}
      >
        <Sheet detents={["medium", "large"]} aria-label="Mailboxes" trigger={<Button>Open sheet</Button>}>
          <div style={{ padding: "8px 24px 40px" }}>
            <strong style={{ fontSize: 28 }}>Mailboxes</strong>
            {ROWS.map((row) => (
              <div key={row} style={{ height: 52, display: "flex", alignItems: "center" }}>
                {row}
              </div>
            ))}
          </div>
        </Sheet>
      </Example>
      <p>
        What scrolls inside is the content itself when it overflows, or an element marked <code>data-sheet-scroll</code>. A sheet opened from inside a sheet stacks
        over it. A NavigationStack inside a sheet takes the sheet&apos;s bar metrics.
      </p>

      <h2>Form sizing, not dismissible</h2>
      <p>
        On an iPad-sized window a sheet with no detents is sized by <code>sizing</code>: a centered form, a page, or a form of a fitted height. With{" "}
        <code>dismissible={"{false}"}</code> nothing but your own button closes it; a drag down rubber-bands.
      </p>
      <FormSheet />

      <h2>FullScreenCover</h2>
      <p>The whole window, opaque, sliding up on the sheet&apos;s spring. It has no drag; Escape dismisses it.</p>
      <Cover />

      <h2>Props</h2>
      <PropsTable
        title="Sheet"
        rows={[
          {
            name: "detents",
            type: '("medium" | "large" | { fraction: number } | { height: number })[]',
            default: '["large"]',
            description: "The heights it rests at.",
          },
          { name: "selectedDetent", type: "number", description: "Index in detents: the one it rests at, controlled." },
          { name: "defaultSelectedDetent", type: "number", description: "Initial detent index when uncontrolled." },
          { name: "onSelectedDetentChange", type: "(index: number) => void", description: "Runs when it settles at another detent." },
          { name: "dragIndicator", type: '"automatic" | "visible" | "hidden"', default: '"automatic"', description: "The grabber. automatic shows it with more than one detent." },
          { name: "cornerRadius", type: "number", description: "Overrides the corner radius." },
          { name: "background", type: "string", description: "One colour instead of the glass and the opaque look." },
          { name: "dismissible", type: "boolean", default: "true", description: "false: no dismissing drag, outside tap or Escape (a rubber band past the bottom)." },
          {
            name: "contentInteraction",
            type: '"resizes" | "scrolls"',
            default: '"resizes"',
            description: "resizes: a drag in the content resizes the sheet up to the largest detent, then scrolls. scrolls: it scrolls.",
          },
          { name: "sizing", type: '"automatic" | "form" | "page" | { fittedHeight: number }', description: "On an iPad-sized window with no detents." },
          { name: "trigger", type: "ReactElement", description: "Cloned: clicking it opens the sheet." },
          { name: "id, aria-label, aria-labelledby", type: "string", description: "On the sheet's dialog." },
          { name: "open", type: "boolean", description: "Controlled open state." },
          { name: "defaultOpen", type: "boolean", default: "false", description: "Initial open state when uncontrolled." },
          { name: "onOpenChange", type: "(open: boolean) => void", description: "Every change, controlled or not." },
          { name: "children", type: "ReactNode", description: "The content." },
        ]}
      />
      <PropsTable
        title="FullScreenCover"
        rows={[
          { name: "background", type: "string", description: "The cover's colour." },
          { name: "trigger", type: "ReactElement", description: "Cloned: clicking it opens the cover." },
          { name: "id, aria-label, aria-labelledby", type: "string", description: "On the cover's dialog." },
          { name: "open, defaultOpen, onOpenChange", type: "boolean, boolean, (open) => void", description: "Open state, as on Sheet." },
          { name: "children", type: "ReactNode", description: "The content." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        On a phone a sheet below large floats scaled, 8 px in from the sides. Both portal to <code>document.body</code>, take focus when they open (Tab stays inside)
        and give it back when they close. Their idiom (phone or iPad layout and motion) is the provider&apos;s. Outside Chromium the sheet draws the frosted
        fallback, or one opaque colour under reduced transparency or <code>fallback=&quot;none&quot;</code>; under reduced motion they appear and go at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".sheet(isPresented:) + .presentationDetents([.medium, .large], selection:)", '<Sheet detents={["medium", "large"]} selectedDetent onSelectedDetentChange>'],
          [".presentationDragIndicator(.visible)", 'dragIndicator="visible"'],
          [".presentationCornerRadius(r) / .presentationBackground(c)", "cornerRadius={r} / background={c}"],
          [".interactiveDismissDisabled()", "dismissible={false}"],
          [".presentationContentInteraction(.scrolls)", 'contentInteraction="scrolls"'],
          [".presentationSizing(.form / .page / .fitted)", 'sizing="form" / "page" / { fittedHeight }'],
          [".fullScreenCover(isPresented:)", "<FullScreenCover>"],
        ]}
      />
    </article>
  );
}

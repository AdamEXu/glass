"use client";

import { Button, CloseGlyph, ConfirmGlyph, type Detent, FullScreenCover, List, NavigationPage, NavigationStack, Section, Sheet, Text, ToolbarItem, useSheetMetrics } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { PresentationPhone } from "./PresentationPhone";

const DETENTS: Detent[] = ["medium", "large"];
const MEDIUM: Detent[] = ["medium"];

function SheetPage({ title, rows, close }: { title: string; rows: number; close: () => void }) {
  const metrics = useSheetMetrics();
  return (
    <NavigationStack
      metrics={metrics}
      root={
        <NavigationPage
          title={title}
          titleDisplayMode="inline"
          toolbar={
            <>
              <ToolbarItem placement="topBarLeading" title="Close" icon={CloseGlyph} onAction={close} />
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent onAction={close} />
            </>
          }
        >
          <List>
            <Section>
              {Array.from({ length: rows }, (_, i) => (
                <Text key={i}>Item {i + 1}</Text>
              ))}
            </Section>
          </List>
        </NavigationPage>
      }
    />
  );
}

const PAGE_CODE = `function SheetPage({ title, rows, close }) {
  const metrics = useSheetMetrics();
  return (
    <NavigationStack
      metrics={metrics}
      root={
        <NavigationPage
          title={title}
          titleDisplayMode="inline"
          toolbar={
            <>
              <ToolbarItem placement="topBarLeading" title="Close" icon={CloseGlyph} onAction={close} />
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent onAction={close} />
            </>
          }
        >
          <List>
            <Section>
              {Array.from({ length: rows }, (_, i) => <Text key={i}>Item {i + 1}</Text>)}
            </Section>
          </List>
        </NavigationPage>
      }
    />
  );
}`;

function Detents() {
  const [open, setOpen] = useState(false);
  const [detent, setDetent] = useState(0);
  return (
    <Example
      code={`${PAGE_CODE}

const [open, setOpen] = useState(false);

<Button buttonStyle="glass" onClick={() => setOpen(true)}>Show Sheet</Button>
<Sheet
  isPresented={open}
  onDismiss={() => setOpen(false)}
  detents={["medium", "large"]}
  onSelectedDetentChange={setDetent}
  aria-label="Sheet"
>
  <SheetPage title="Sheet" rows={20} close={() => setOpen(false)} />
</Sheet>`}
    >
      <PresentationPhone title="Mail">
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          Show Sheet
        </Button>
        <Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={DETENTS} onSelectedDetentChange={setDetent} aria-label="Sheet">
          <SheetPage title="Sheet" rows={20} close={() => setOpen(false)} />
        </Sheet>
      </PresentationPhone>
      <span className="doc-readout">{open ? `at ${detent === 0 ? "medium" : "large"}` : "closed"}</span>
    </Example>
  );
}

function Locked() {
  const [open, setOpen] = useState(false);
  return (
    <Example
      code={`<Button buttonStyle="glass" onClick={() => setOpen(true)}>Edit Profile</Button>
<Sheet
  isPresented={open}
  onDismiss={() => setOpen(false)}
  detents={["medium"]}
  dragIndicator="visible"
  interactiveDismissDisabled
  aria-label="Edit Profile"
>
  <SheetPage title="Edit Profile" rows={4} close={() => setOpen(false)} />
</Sheet>`}
    >
      <PresentationPhone title="Profile" offset={2}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          Edit Profile
        </Button>
        <Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={MEDIUM} dragIndicator="visible" interactiveDismissDisabled aria-label="Edit Profile">
          <SheetPage title="Edit Profile" rows={4} close={() => setOpen(false)} />
        </Sheet>
      </PresentationPhone>
    </Example>
  );
}

function Cover() {
  const [open, setOpen] = useState(false);
  return (
    <Example
      code={`<Button buttonStyle="glass" onClick={() => setOpen(true)}>Show Cover</Button>
<FullScreenCover isPresented={open} onDismiss={() => setOpen(false)} aria-label="Cover">
  <SheetPage title="Cover" rows={30} close={() => setOpen(false)} />
</FullScreenCover>`}
    >
      <PresentationPhone title="Welcome" offset={6}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          Show Cover
        </Button>
        <FullScreenCover isPresented={open} onDismiss={() => setOpen(false)} aria-label="Cover">
          <SheetPage title="Cover" rows={30} close={() => setOpen(false)} />
        </FullScreenCover>
      </PresentationPhone>
    </Example>
  );
}

export default function SheetDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Sheet"
        summary="A panel that slides up from the bottom and rests at detents. Below large it is glass; at large it is opaque and fills the width."
        importLine={`import { FullScreenCover, Sheet, useSheetMetrics } from "@adamexu/glass";`}
      />

      <h2>Detents</h2>
      <p>
        A finger drives the sheet one to one, with a rubber band past the ends. A release picks the detent its speed projects to, or dismisses it past halfway
        down. A tap on the grabber goes to the next detent, and a mouse wheel scrolls the content, or pulls the sheet like a finger when there is nothing to scroll
        that way. The glass to opaque change happens near the middle under a finger, and on a spring.
      </p>
      <p>
        As in research&apos;s demo app, the content is a <code>NavigationStack</code> with <code>metrics={"{useSheetMetrics()}"}</code>, so its bar fits the
        sheet; its page&apos;s scroller is what scrolls inside, and a drag in the content resizes the sheet up to the largest detent before it scrolls. The demos
        sit in a <code>PresentationRoot</code> over their phone frame (see Alert).
      </p>
      <Detents />
      <p>A sheet presented from inside a sheet&apos;s content stacks over it.</p>

      <h2>Not dismissible</h2>
      <p>
        With <code>interactiveDismissDisabled</code> no drag, outside tap or Escape closes it: a drag down rubber-bands, and only your own button sets{" "}
        <code>isPresented</code> back to false. <code>dragIndicator=&quot;visible&quot;</code> shows the grabber with one detent.
      </p>
      <Locked />

      <h2>FullScreenCover</h2>
      <p>The whole window, opaque, sliding up on the sheet&apos;s spring. It has no drag; Escape dismisses it.</p>
      <Cover />

      <h2>Props</h2>
      <PropsTable
        title="Sheet"
        rows={[
          { name: "isPresented", type: "boolean", description: "Required. Shown while true." },
          { name: "onDismiss", type: "() => void", description: "Runs when a drag, an outside tap or Escape dismisses it: set isPresented back to false." },
          { name: "detents", type: '("medium" | "large" | { fraction: number } | { height: number })[]', default: '["large"]', description: "The heights it rests at." },
          { name: "selectedDetent", type: "number", default: "0", description: "Index in detents: the one it opens at, and moves to when it changes." },
          { name: "onSelectedDetentChange", type: "(index: number) => void", description: "Runs when it settles at another detent." },
          { name: "dragIndicator", type: '"automatic" | "visible" | "hidden"', default: '"automatic"', description: "The grabber. automatic shows it with more than one detent." },
          { name: "cornerRadius", type: "number", description: "Overrides the corner radius." },
          { name: "background", type: "string", description: "One colour instead of the glass and the opaque look." },
          { name: "interactiveDismissDisabled", type: "boolean", default: "false", description: "No dismissing drag, outside tap or Escape (a rubber band past the bottom)." },
          {
            name: "contentInteraction",
            type: '"automatic" | "resizes" | "scrolls"',
            default: '"automatic"',
            description: "automatic and resizes: a drag in the content resizes the sheet up to the largest detent, then scrolls. scrolls: it scrolls.",
          },
          { name: "sizing", type: '"automatic" | "form" | "page" | { fittedHeight: number }', default: '"automatic"', description: "On an iPad-sized window (1032 px both ways) with no detents: a centered form, a page, or a form of that height." },
          { name: "aria-label", type: "string", default: '"Sheet"', description: "On the sheet's dialog." },
          { name: "children", type: "ReactNode", description: "The content." },
          { name: "glass", type: "{ frostSize?: number; tableSize?: number; tintAmount?: number }", description: "Fitting only: which measured sizes draw the glass." },
        ]}
      />
      <PropsTable
        title="FullScreenCover"
        rows={[
          { name: "isPresented", type: "boolean", description: "Required. Shown while true." },
          { name: "onDismiss", type: "() => void", description: "Runs on Escape: set isPresented back to false." },
          { name: "background", type: "string", default: "white, black in dark", description: "The cover's colour." },
          { name: "aria-label", type: "string", default: '"Cover"', description: "On the cover's dialog." },
          { name: "children", type: "ReactNode", description: "The content." },
        ]}
      />
      <PropsTable
        title="useSheetMetrics"
        rows={[{ name: "useSheetMetrics()", type: "Metrics", description: "The bar metrics of the sheet it is called in: pass them to a NavigationStack inside as metrics." }]}
      />

      <h2>Behaviour</h2>
      <p>
        On a phone a sheet below large floats scaled, in from the sides. Its glass presses and leans sideways under a finger. Both portal to the root of their{" "}
        <code>PresentationRoot</code>, or <code>document.body</code>, take focus when they open (Tab stays inside) and give it back when they close. Their layout
        follows the idiom and the window&apos;s size. The glass targets Chromium.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".sheet(isPresented:) { }", "<Sheet isPresented onDismiss>"],
          [".presentationDetents([.medium, .large], selection:)", '<Sheet detents={["medium", "large"]} selectedDetent onSelectedDetentChange>'],
          [".presentationDetents([.fraction(0.3), .height(300)])", "detents={[{ fraction: 0.3 }, { height: 300 }]}"],
          [".presentationDragIndicator(.visible)", 'dragIndicator="visible"'],
          [".presentationCornerRadius(r) / .presentationBackground(c)", "cornerRadius={r} / background={c}"],
          [".interactiveDismissDisabled()", "interactiveDismissDisabled"],
          [".presentationContentInteraction(.scrolls)", 'contentInteraction="scrolls"'],
          [".presentationSizing(.form / .page / .fitted)", 'sizing="form" / "page" / { fittedHeight }'],
          [".fullScreenCover(isPresented:) { }", "<FullScreenCover isPresented onDismiss>"],
        ]}
      />
    </article>
  );
}

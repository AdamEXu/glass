"use client";

import { Button, ConfirmationDialog } from "@adamexu/glass";
import { useRef, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { PresentationPhone } from "./PresentationPhone";

function FromButton() {
  const source = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("nothing chosen");
  return (
    <Example
      code={`const source = useRef<HTMLSpanElement>(null);
const [open, setOpen] = useState(false);

<Button buttonStyle="glass" onClick={() => setOpen(true)}>
  <span ref={source}>Share</span>
</Button>
<ConfirmationDialog
  title="Share This Album?"
  actions={[
    { title: "Share Link", action: () => setChoice("Share Link") },
    { title: "Invite People", action: () => setChoice("Invite People") },
    { title: "Stop Sharing", role: "destructive", action: () => setChoice("Stop Sharing") },
    { title: "Cancel", role: "cancel" },
  ]}
  source={source}
  isPresented={open}
  onDismiss={() => setOpen(false)}
/>`}
    >
      <PresentationPhone title="Albums">
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          <span ref={source}>Share</span>
        </Button>
        <ConfirmationDialog
          title="Share This Album?"
          actions={[
            { title: "Share Link", action: () => setChoice("Share Link") },
            { title: "Invite People", action: () => setChoice("Invite People") },
            { title: "Stop Sharing", role: "destructive", action: () => setChoice("Stop Sharing") },
            { title: "Cancel", role: "cancel" },
          ]}
          source={source}
          isPresented={open}
          onDismiss={() => setOpen(false)}
        />
      </PresentationPhone>
      <span className="doc-readout">{choice}</span>
    </Example>
  );
}

function WithTitle() {
  const source = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("nothing chosen");
  return (
    <Example
      code={`const source = useRef<HTMLSpanElement>(null);
const [open, setOpen] = useState(false);

<Button buttonStyle="glass" onClick={() => setOpen(true)}>
  <span ref={source}>Options</span>
</Button>
<ConfirmationDialog
  title="Draft 3"
  titleVisibility="visible"
  message="This draft hasn't been sent."
  actions={[
    { title: "Send Now", action: () => setChoice("Send Now") },
    { title: "Discard", role: "destructive", action: () => setChoice("Discard") },
    { title: "Cancel", role: "cancel" },
  ]}
  source={source}
  isPresented={open}
  onDismiss={() => setOpen(false)}
/>`}
    >
      <PresentationPhone title="Drafts" offset={5}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          <span ref={source}>Options</span>
        </Button>
        <ConfirmationDialog
          title="Draft 3"
          titleVisibility="visible"
          message="This draft hasn't been sent."
          actions={[
            { title: "Send Now", action: () => setChoice("Send Now") },
            { title: "Discard", role: "destructive", action: () => setChoice("Discard") },
            { title: "Cancel", role: "cancel" },
          ]}
          source={source}
          isPresented={open}
          onDismiss={() => setOpen(false)}
        />
      </PresentationPhone>
      <span className="doc-readout">{choice}</span>
    </Example>
  );
}

export default function ConfirmationDialogDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="ConfirmationDialog"
        summary="A glass bubble of actions with a tail pointing at what opened it: above it, else below, else beside."
        importLine={`import { ConfirmationDialog } from "@adamexu/glass";`}
      />

      <h2>From a button</h2>
      <p>
        <code>source</code> is what it points at: a ref to an element, or a box in the window. As in research&apos;s demo app, the ref goes on the button&apos;s
        label. The cancel action isn&apos;t drawn: Escape and a tap outside cancel. The title is hidden by default, as on iOS.
      </p>
      <FromButton />

      <h2>With a visible title and a message</h2>
      <p>
        <code>titleVisibility=&quot;visible&quot;</code> draws the title over the message. The demos sit in a <code>PresentationRoot</code> over their phone frame
        (see Alert), so the bubble is placed in the frame.
      </p>
      <WithTitle />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "title", type: "string", description: "Required. Labels the dialog, drawn when visible." },
          { name: "titleVisibility", type: '"visible" | "hidden" | "automatic"', default: '"automatic"', description: "automatic hides it, as iOS does." },
          { name: "message", type: "string", description: "Text under the title." },
          { name: "actions", type: "PresentationAction[]", description: "Required. The cancel action isn't drawn: Escape and a tap outside cancel." },
          { name: "source", type: "RefObject<HTMLElement | null> | Frame", description: "What it points at: an element, or a box in the window's coordinates." },
          { name: "isPresented", type: "boolean", description: "Required. Shown while true." },
          { name: "onDismiss", type: "() => void", description: "Runs after a button's action, a tap outside or Escape: set isPresented back to false." },
          { name: "glass", type: "{ frostSize?: number; tableSize?: number }", description: "Fitting only: which measured sizes draw the glass." },
        ]}
      />
      <PropsTable
        title="PresentationAction"
        rows={[
          { name: "title", type: "string", description: "The button's title." },
          { name: "role", type: '"destructive" | "cancel"', description: "destructive draws it red; cancel is not drawn, and its action runs on Escape." },
          { name: "action", type: "() => void", description: "Runs when it is chosen, before onDismiss." },
        ]}
      />
      <PropsTable
        title="Frame"
        rows={[{ name: "{ x, y, width, height }", type: "number", description: "A box in the presentation window, in CSS px from its top left." }]}
      />

      <h2>Behaviour</h2>
      <p>
        The bubble is a <code>role=&quot;dialog&quot;</code>. It portals to the root of its <code>PresentationRoot</code>, or <code>document.body</code>, takes
        focus when it opens (Tab stays inside), gives it back when it closes, and closes on Escape or a tap outside. On a phone it grows from its top center; on an
        iPad from the side facing the source when there isn&apos;t much room below. The glass targets Chromium.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".confirmationDialog(title, isPresented:, titleVisibility:) { } message: { }", "<ConfirmationDialog title titleVisibility message actions isPresented onDismiss>"],
          ["Button(title, role: .destructive / .cancel) { } in a presentation", '{ title, role: "destructive" / "cancel", action }'],
          ["the view it is attached to", "source={ref} (an element, or a Frame)"],
        ]}
      />
    </article>
  );
}

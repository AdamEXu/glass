"use client";

import { Button, ConfirmationDialog } from "@adamexu/glass";
import { Share } from "lucide-react";
import { useRef, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Anchored() {
  const target = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("nothing chosen");
  return (
    <Example
      code={`const target = useRef<HTMLSpanElement>(null);
const [open, setOpen] = useState(false);

<span ref={target}>Draft 3</span>
<Button onClick={() => setOpen(true)}>Options for the draft</Button>
<ConfirmationDialog
  title="Draft 3"
  titleVisibility="visible"
  message="This draft hasn't been sent."
  anchor={target}
  open={open}
  onOpenChange={setOpen}
  actions={[
    { label: "Send now", onAction: () => setChoice("Send now") },
    { label: "Discard", role: "destructive", onAction: () => setChoice("Discard") },
    { label: "Cancel", role: "cancel" },
  ]}
/>`}
    >
      <span ref={target} className="doc-chip">
        Draft 3
      </span>
      <Button onClick={() => setOpen(true)}>Options for the draft</Button>
      <ConfirmationDialog
        title="Draft 3"
        titleVisibility="visible"
        message="This draft hasn't been sent."
        anchor={target}
        open={open}
        onOpenChange={setOpen}
        actions={[
          { label: "Send now", onAction: () => setChoice("Send now") },
          { label: "Discard", role: "destructive", onAction: () => setChoice("Discard") },
          { label: "Cancel", role: "cancel" },
        ]}
      />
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

      <h2>From a trigger</h2>
      <p>
        The trigger opens it and is what it points at. The cancel action isn&apos;t drawn: Escape and a tap outside cancel. The title is hidden by default, as on
        iOS.
      </p>
      <Example
        code={`<ConfirmationDialog
  title="Share this album?"
  actions={[
    { label: "Share link" },
    { label: "Invite people" },
    { label: "Stop sharing", role: "destructive" },
    { label: "Cancel", role: "cancel" },
  ]}
  trigger={<Button icon={<Share />} aria-label="Share" />}
/>`}
      >
        <ConfirmationDialog
          title="Share this album?"
          actions={[{ label: "Share link" }, { label: "Invite people" }, { label: "Stop sharing", role: "destructive" }, { label: "Cancel", role: "cancel" }]}
          trigger={<Button shape="circle" size="large" icon={<Share size={20} strokeWidth={2.25} />} aria-label="Share" />}
        />
      </Example>

      <h2>Anchored, with a visible title</h2>
      <p>
        <code>anchor</code> points it at something other than its trigger: a ref, or a box in the viewport. Here it is opened from state.
      </p>
      <Anchored />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "title", type: "string", description: "Required. Labels the dialog, drawn when visible." },
          { name: "titleVisibility", type: '"visible" | "hidden" | "automatic"', default: '"automatic"', description: "automatic hides it, as iOS does." },
          { name: "message", type: "string", description: "Text under the title." },
          { name: "actions", type: "PresentationAction[]", description: "Required. The cancel action isn't drawn: Escape and a tap outside cancel." },
          { name: "trigger", type: "ReactElement", description: "Cloned: clicking it opens the dialog, and it is what the dialog points at." },
          { name: "anchor", type: "Anchor", description: "What it points at, when not the trigger." },
          { name: "open", type: "boolean", description: "Controlled open state." },
          { name: "defaultOpen", type: "boolean", default: "false", description: "Initial open state when uncontrolled." },
          { name: "onOpenChange", type: "(open: boolean) => void", description: "Every change, controlled or not." },
        ]}
      />
      <PropsTable
        title="PresentationAction"
        rows={[
          { name: "label", type: "string", description: "The button's title." },
          { name: "role", type: '"destructive" | "cancel"', description: "destructive draws it red; cancel is not drawn and runs on Escape or a tap outside." },
          { name: "onAction", type: "() => void", description: "Runs when it is chosen." },
        ]}
      />
      <PropsTable
        title="Anchor"
        rows={[
          { name: "RefObject<HTMLElement | null>", type: "ref", description: "An element to point at." },
          { name: "{ x, y, width, height }", type: "box", description: "A box in the viewport, in CSS px." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The bubble is a <code>role=&quot;dialog&quot;</code>. It portals to <code>document.body</code>, takes focus when it opens (Tab stays inside), gives it back
        when it closes, and closes on Escape or a tap outside. The trigger gets <code>aria-haspopup</code>, <code>aria-expanded</code> and{" "}
        <code>aria-controls</code>. Outside Chromium it draws the frosted fallback; under reduced motion it appears and goes at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".confirmationDialog(title, isPresented:, titleVisibility:)", "<ConfirmationDialog title titleVisibility actions trigger>"],
          ["Button(title, role: .destructive / .cancel) in a presentation", '{ label, role: "destructive" / "cancel", onAction }'],
        ]}
      />
    </article>
  );
}

"use client";

import { Alert, Button } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Controlled() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <Example
      code={`const [open, setOpen] = useState(false);
const [name, setName] = useState("");

<Button onClick={() => setOpen(true)}>Rename</Button>
<Alert
  open={open}
  onOpenChange={setOpen}
  title="Rename folder"
  message="Enter a new name for this folder."
  textField={{ placeholder: "Name", value: name, onValueChange: setName }}
  actions={[
    { label: "Cancel", role: "cancel" },
    { label: "Save", onAction: () => setSaved(name) },
  ]}
/>`}
    >
      <Button onClick={() => setOpen(true)}>Rename</Button>
      <Alert
        open={open}
        onOpenChange={setOpen}
        title="Rename folder"
        message="Enter a new name for this folder."
        textField={{ placeholder: "Name", value: name, onValueChange: setName }}
        actions={[
          { label: "Cancel", role: "cancel" },
          { label: "Save", onAction: () => setSaved(name) },
        ]}
      />
      <span className="doc-readout">{saved === null ? "not saved" : `saved "${saved}"`}</span>
    </Example>
  );
}

export default function AlertDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Alert"
        summary="A glass panel centered in the window over a dim. Its glass is interactive: it swells, lights and leans after a finger."
        importLine={`import { Alert } from "@adamexu/glass";`}
      />

      <h2>Actions</h2>
      <p>
        With no actions an alert has one OK button. Two short actions share a row with the cancel action first; more stack, with the cancel action last. A{" "}
        <code>trigger</code> element opens it when clicked.
      </p>
      <Example
        code={`<Alert
  title="Delete this album?"
  message="Its items stay in your library."
  actions={[
    { label: "Cancel", role: "cancel" },
    { label: "Delete", role: "destructive" },
  ]}
  trigger={<Button>Two actions</Button>}
/>
<Alert
  title="Save changes?"
  actions={[
    { label: "Save" },
    { label: "Don't Save", role: "destructive" },
    { label: "Cancel", role: "cancel" },
  ]}
  trigger={<Button>Stacked</Button>}
/>
<Alert title="Copied" trigger={<Button>Default OK</Button>} />`}
      >
        <div className="example__row">
          <Alert
            title="Delete this album?"
            message="Its items stay in your library."
            actions={[
              { label: "Cancel", role: "cancel" },
              { label: "Delete", role: "destructive" },
            ]}
            trigger={<Button>Two actions</Button>}
          />
          <Alert
            title="Save changes?"
            actions={[{ label: "Save" }, { label: "Don't Save", role: "destructive" }, { label: "Cancel", role: "cancel" }]}
            trigger={<Button>Stacked</Button>}
          />
          <Alert title="Copied" trigger={<Button>Default OK</Button>} />
        </div>
      </Example>

      <h2>Controlled, with a text field</h2>
      <p>
        <code>open</code> and <code>onOpenChange</code> control it; <code>onOpenChange</code> hears every change either way. <code>textField</code> adds a field above
        the buttons.
      </p>
      <Controlled />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "title", type: "string", description: "Required. Labels the dialog." },
          { name: "message", type: "string", description: "Describes the dialog." },
          { name: "actions", type: "PresentationAction[]", default: "one OK", description: "Two short ones share a row (cancel first); more stack (cancel last)." },
          {
            name: "textField",
            type: '{ placeholder: string; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; type?: "text" | "password" }',
            description: "A text field above the buttons.",
          },
          { name: "trigger", type: "ReactElement", description: "Cloned: clicking it opens the alert, and it gets aria-haspopup, aria-expanded and aria-controls." },
          { name: "open", type: "boolean", description: "Controlled open state." },
          { name: "defaultOpen", type: "boolean", default: "false", description: "Initial open state when uncontrolled." },
          { name: "onOpenChange", type: "(open: boolean) => void", description: "Every change, controlled or not." },
        ]}
      />
      <PropsTable
        title="PresentationAction"
        rows={[
          { name: "label", type: "string", description: "The button's title." },
          { name: "role", type: '"destructive" | "cancel"', description: "destructive draws it red; cancel is what Escape runs." },
          { name: "onAction", type: "() => void", description: "Runs when it is chosen. The alert closes." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The panel is a <code>role=&quot;alertdialog&quot;</code>, labelled by its title and described by its message. It portals to <code>document.body</code>,
        takes focus when it opens (Tab stays inside) and gives it back when it closes. A tap outside is refused; Escape runs the cancel action, and only an alert
        with one closes on Escape. A press on a button acts when it lifts on it.
      </p>
      <p>
        The layout and motion follow the provider&apos;s idiom (phone or iPad). Outside Chromium it draws the frosted fallback, or one opaque colour under reduced
        transparency or <code>fallback=&quot;none&quot;</code>. Under reduced motion it appears and goes at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".alert(title, isPresented:) { actions } message: { }", "<Alert title message actions open onOpenChange>"],
          ["Button(title, role: .destructive / .cancel) in a presentation", '{ label, role: "destructive" / "cancel", onAction }'],
        ]}
      />
    </article>
  );
}

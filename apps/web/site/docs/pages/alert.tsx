"use client";

import { Alert, Button } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { PresentationPhone } from "./PresentationPhone";

function Actions() {
  const [shown, setShown] = useState<"two" | "stacked" | "ok" | null>(null);
  const [last, setLast] = useState("nothing chosen");
  const close = () => setShown(null);
  const choose = (title: string) => () => setLast(title);
  return (
    <Example
      code={`const [shown, setShown] = useState<"two" | "stacked" | "ok" | null>(null);
const close = () => setShown(null);

<Button buttonStyle="glass" onClick={() => setShown("two")}>Two Actions</Button>
<Button buttonStyle="glass" onClick={() => setShown("stacked")}>Stacked</Button>
<Button buttonStyle="glass" onClick={() => setShown("ok")}>Default OK</Button>

<Alert
  title="Delete Album?"
  message="Its items stay in your library."
  actions={[
    { title: "Delete", role: "destructive", action: () => setLast("Delete") },
    { title: "Cancel", role: "cancel" },
  ]}
  isPresented={shown === "two"}
  onDismiss={close}
/>
<Alert
  title="Save Changes?"
  actions={[
    { title: "Save" },
    { title: "Don't Save", role: "destructive" },
    { title: "Cancel", role: "cancel" },
  ]}
  isPresented={shown === "stacked"}
  onDismiss={close}
/>
<Alert title="Copied" isPresented={shown === "ok"} onDismiss={close} />`}
    >
      <PresentationPhone title="Albums">
        <Button buttonStyle="glass" onClick={() => setShown("two")}>
          Two Actions
        </Button>
        <Button buttonStyle="glass" onClick={() => setShown("stacked")}>
          Stacked
        </Button>
        <Button buttonStyle="glass" onClick={() => setShown("ok")}>
          Default OK
        </Button>
        <Alert
          title="Delete Album?"
          message="Its items stay in your library."
          actions={[
            { title: "Delete", role: "destructive", action: choose("Delete") },
            { title: "Cancel", role: "cancel", action: choose("Cancel") },
          ]}
          isPresented={shown === "two"}
          onDismiss={close}
        />
        <Alert
          title="Save Changes?"
          actions={[
            { title: "Save", action: choose("Save") },
            { title: "Don't Save", role: "destructive", action: choose("Don't Save") },
            { title: "Cancel", role: "cancel", action: choose("Cancel") },
          ]}
          isPresented={shown === "stacked"}
          onDismiss={close}
        />
        <Alert title="Copied" isPresented={shown === "ok"} onDismiss={close} />
      </PresentationPhone>
      <span className="doc-readout">{last}</span>
    </Example>
  );
}

function WithField() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <Example
      code={`const [open, setOpen] = useState(false);
const [name, setName] = useState("");

<Button buttonStyle="glass" onClick={() => setOpen(true)}>Rename</Button>
<Alert
  title="Rename Folder"
  message="Enter a new name for this folder."
  field={{ placeholder: "Name", value: name, onChange: setName }}
  actions={[
    { title: "Cancel", role: "cancel" },
    { title: "Save", action: () => setSaved(name) },
  ]}
  isPresented={open}
  onDismiss={() => setOpen(false)}
/>`}
    >
      <PresentationPhone title="Folders" offset={3}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>
          Rename
        </Button>
        <Alert
          title="Rename Folder"
          message="Enter a new name for this folder."
          field={{ placeholder: "Name", value: name, onChange: setName }}
          actions={[
            { title: "Cancel", role: "cancel" },
            { title: "Save", action: () => setSaved(name) },
          ]}
          isPresented={open}
          onDismiss={() => setOpen(false)}
        />
      </PresentationPhone>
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
        As in SwiftUI, the alert shows while <code>isPresented</code> is true, and <code>onDismiss</code> is how it asks to go: after any of its buttons runs its{" "}
        <code>action</code>, set your state back to false. With no actions an alert has one OK button. Two short actions share a row with the cancel action first;
        more stack, with the cancel action last.
      </p>
      <p>
        Presentations center in a window. With no <code>PresentationRoot</code> it is the browser&apos;s, and its width picks the layout: 668 px or wider is an
        iPad&apos;s. Each phone frame on these pages is its own window,{" "}
        <code>{`<PresentationRoot idiom="phone" window={frameRect} root={frameElement}>`}</code> around its content, so the alert centers and dims in the frame.
      </p>
      <Actions />

      <h2>With a text field</h2>
      <p>
        <code>field</code> adds a text field above the buttons. It is controlled: pass its <code>value</code> and update it in <code>onChange</code>.
      </p>
      <WithField />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "title", type: "string", description: "Required. Labels the dialog." },
          { name: "message", type: "string", description: "Text under the title." },
          { name: "actions", type: "PresentationAction[]", default: "one OK", description: "Two short ones share a row (cancel first); more stack (cancel last)." },
          { name: "field", type: "{ placeholder: string; value: string; onChange: (value: string) => void }", description: "A text field above the buttons." },
          { name: "isPresented", type: "boolean", description: "Required. Shown while true." },
          { name: "onDismiss", type: "() => void", description: "Runs after a button's action: set isPresented back to false." },
          { name: "glass", type: "{ frostSize?: number; tableSize?: number }", description: "Fitting only: which measured sizes draw the glass." },
        ]}
      />
      <PropsTable
        title="PresentationAction"
        rows={[
          { name: "title", type: "string", description: "The button's title." },
          { name: "role", type: '"destructive" | "cancel"', description: "destructive draws it red; cancel is what Escape runs." },
          { name: "action", type: "() => void", description: "Runs when it is chosen, before onDismiss." },
        ]}
      />
      <PropsTable
        title="PresentationRoot"
        rows={[
          { name: "idiom", type: '"phone" | "pad" | "duoOuter" | "duoInner"', default: "from the window", description: "Layout and motion of what presents inside. Unset: the browser window's width picks phone or pad." },
          { name: "window", type: "{ x: number; y: number; width: number; height: number }", default: "the browser window", description: "The window presentations center in, in viewport px." },
          { name: "root", type: "HTMLElement | null", default: "document.body", description: "Where they portal. Set, the layer sits at its top left, sized to window." },
          { name: "children", type: "ReactNode", description: "What presents in it: alerts, dialogs, popovers, sheets and menus." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The panel is a <code>role=&quot;alertdialog&quot;</code> labelled by its title. It portals to the root of its <code>PresentationRoot</code>, or{" "}
        <code>document.body</code>, takes focus when it opens (Tab stays inside) and gives it back when it closes. A tap outside is refused; Escape runs the cancel
        action, and only an alert with one closes on Escape. A press on a button acts when it lifts on it, and the panel leans after the finger.
      </p>
      <p>
        The layout and motion follow the idiom. The glass targets Chromium. <code>PresentationLayer</code> (the portal, dim and outside touch) and{" "}
        <code>usePresentation</code> (a presentation&apos;s phases and springs) are what the alert, dialog and popover are built from, exported for your own.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".alert(title, isPresented:) { actions } message: { }", "<Alert title message actions isPresented onDismiss>"],
          ["Button(title, role: .destructive / .cancel) { } in a presentation", '{ title, role: "destructive" / "cancel", action }'],
          ["TextField(placeholder, text:) in an alert", "field={{ placeholder, value, onChange }}"],
        ]}
      />
    </article>
  );
}

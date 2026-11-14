"use client";

import {
  Button,
  Form,
  Label,
  LabeledContent,
  Link,
  List,
  type ListVariant,
  Section,
  SegmentedControl,
  Slider,
  Stepper,
  SwipeActions,
  Switch,
  Text,
} from "@adamexu/glass";
import { Archive, Bell, Flag, Folder, Moon, Star, Sun } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

const FOLDERS = ["Projects", "Receipts", "Recipes", "Travel", "Reading", "Music", "Photos", "Taxes"];

function ListExample() {
  const [variant, setVariant] = useState<ListVariant>("insetGrouped");
  const [editing, setEditing] = useState(false);
  const [folders, setFolders] = useState(FOLDERS);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  return (
    <Example
      backdrop="plain"
      code={`const [variant, setVariant] = useState<ListVariant>("insetGrouped");
const [folders, setFolders] = useState(["Projects", "Receipts", "Recipes", "Travel"]);
const [editing, setEditing] = useState(false);
const [selection, setSelection] = useState<Set<string>>(new Set());

<List variant={variant} editing={editing} selection={selection} onSelectionChange={setSelection}>
  <Section header="Pinned">
    <SwipeActions
      key="starred"
      leading={[{ label: "Flag", tint: "#ff9500", icon: <Flag /> }]}
      trailing={[{ label: "Archive", icon: <Archive /> }]}
    >
      <Label icon={<Star />}>Starred</Label>
    </SwipeActions>
    <Text key="alerts" subtitle="3 new today">Alerts</Text>
  </Section>
  <Section
    header="Folders"
    footer="Swipe a folder left to delete it."
    onDelete={(index) => setFolders(folders.filter((_, i) => i !== index))}
    onMove={(from, to) => setFolders(move(folders, from, to))}
  >
    {folders.map((name) => (
      <Label key={name} icon={<Folder />}>{name}</Label>
    ))}
  </Section>
</List>`}
    >
      <div className="example__row">
        <SegmentedControl<ListVariant>
          aria-label="List style"
          hug
          value={variant}
          onValueChange={setVariant}
          items={[
            { value: "insetGrouped", label: "Inset grouped" },
            { value: "grouped", label: "Grouped" },
            { value: "plain", label: "Plain" },
          ]}
        />
        <Button onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</Button>
        <Button onClick={() => setFolders(FOLDERS)}>Reset</Button>
      </div>
      <Phone title="Folders">
        <List variant={variant} editing={editing} selection={selection} onSelectionChange={setSelection} aria-label="Folders">
          <Section header="Pinned">
            <SwipeActions
              key="starred"
              leading={[{ label: "Flag", tint: "#ff9500", icon: <Flag size={20} /> }]}
              trailing={[{ label: "Archive", icon: <Archive size={20} /> }]}
            >
              <Label icon={<Star />}>Starred</Label>
            </SwipeActions>
            <Text key="alerts" subtitle="3 new today">
              Alerts
            </Text>
          </Section>
          <Section
            header="Folders"
            footer="Swipe a folder left to delete it."
            onDelete={(index) => setFolders(folders.filter((_, i) => i !== index))}
            onMove={(from, to) => setFolders(move(folders, from, to))}
          >
            {folders.map((name) => (
              <Label key={name} icon={<Folder />}>
                {name}
              </Label>
            ))}
          </Section>
        </List>
      </Phone>
      <span className="doc-readout">selected: {selection.size ? [...selection].join(", ") : "none"}</span>
    </Example>
  );
}

function move<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to > from ? to - 1 : to, 0, item);
  return next;
}

function FormExample() {
  const [guests, setGuests] = useState(2);
  return (
    <Example
      backdrop="plain"
      code={`<Form>
  <Section header="Display">
    <SegmentedControl key="mode" aria-label="Mode" defaultValue="auto"
      items={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Auto" }]} />
    <Switch key="bold" defaultChecked>Bold text</Switch>
    <Slider key="brightness" aria-label="Brightness" defaultValue={0.5} minLabel={<Sun />} maxLabel={<Moon />} />
  </Section>
  <Section header="Booking" footer="Rows hold their own controls.">
    <Stepper key="guests" label={\`Guests: \${guests}\`} value={guests} onValueChange={setGuests} min={1} max={8} />
    <LabeledContent key="version" label="Version" value="0.1.0" />
    <Label key="alerts" icon={<Bell />}>Alerts</Label>
  </Section>
  <Section>
    <Link key="help" href="/docs">Help</Link>
    <Button key="reset">Reset settings</Button>
    <Button key="delete" destructive>Delete account</Button>
  </Section>
</Form>`}
    >
      <Phone title="Settings">
        <Form aria-label="Settings">
          <Section header="Display">
            <SegmentedControl
              key="mode"
              aria-label="Mode"
              defaultValue="auto"
              items={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "auto", label: "Auto" },
              ]}
            />
            <Switch key="bold" defaultChecked>
              Bold text
            </Switch>
            <Slider key="brightness" aria-label="Brightness" defaultValue={0.5} minLabel={<Sun size={16} />} maxLabel={<Moon size={16} />} />
          </Section>
          <Section header="Booking" footer="Rows hold their own controls.">
            <Stepper key="guests" label={`Guests: ${guests}`} value={guests} onValueChange={setGuests} min={1} max={8} />
            <LabeledContent key="version" label="Version" value="0.1.0" />
            <Label key="alerts" icon={<Bell />}>
              Alerts
            </Label>
          </Section>
          <Section>
            <Link key="help" href="/docs">
              Help
            </Link>
            <Button key="reset">Reset settings</Button>
            <Button key="delete" destructive>
              Delete account
            </Button>
          </Section>
        </Form>
      </Phone>
    </Example>
  );
}

export default function ListDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="List and Form"
        summary="Grouped rows in every iOS list style, with sections, swipe actions, delete, reorder and selection. A Form is a List with form row metrics."
        importLine={`import { Form, Label, LabeledContent, List, Section, SwipeActions, Text } from "@adamexu/glass";`}
      />

      <h2>List</h2>
      <p>
        Each child of a <code>Section</code> is a row; give every row a key. Press and hold a row, swipe one either way, delete with a swipe, or switch to edit mode
        to delete, reorder and select. Removed rows fade while the rest close up.
      </p>
      <ListExample />

      <h2>Form</h2>
      <p>
        What a row is depends on its element. A <code>Switch</code>, <code>Slider</code>, <code>Stepper</code>, <code>Gauge</code>,{" "}
        <code>SegmentedControl</code> or a <code>Button</code> with a variant is drawn in the row and keeps its own touches. A <code>Button</code> with no variant is
        the row&apos;s press in the accent colour (red with <code>destructive</code>), and a <code>Link</code> opens on release.
      </p>
      <FormExample />

      <h2>Props</h2>
      <PropsTable
        title="List"
        rows={[
          {
            name: "variant",
            type: '"automatic" | "insetGrouped" | "grouped" | "inset" | "plain" | "sidebar"',
            default: '"automatic"',
            description: "automatic is insetGrouped.",
          },
          { name: "editing", type: "boolean", default: "false", description: "Minus or selection circles at the leading edge, reorder handles at the trailing." },
          { name: "selection", type: "ReadonlySet<string>", description: "Rows' keys. While editing each row has a circle." },
          { name: "onSelectionChange", type: "(next: Set<string>) => void", description: "Runs with the new selection." },
          { name: "headerWeight", type: "400 | 600", default: "600", description: "400: headers lose their semibold, as a font set on the whole list does." },
          { name: "aria-label", type: "string", description: "Names the list." },
          { name: "className, style", type: "string, CSSProperties", description: "On the list element." },
          { name: "children", type: "ReactNode", description: "Section elements." },
        ]}
      />
      <p>
        <code>Form</code> takes the same props except <code>variant</code>: it is always insetGrouped, with form row metrics.
      </p>
      <PropsTable
        title="Section"
        rows={[
          { name: "header", type: "ReactNode", description: "Above the rows." },
          { name: "footer", type: "ReactNode", description: "Below the rows." },
          { name: "onDelete", type: "(index: number) => void", description: "Adds swipe to delete and the minus circles. Remove the row from your data." },
          { name: "onMove", type: "(from: number, to: number) => void", description: "Reorder handles while editing; to is the index to insert before, in the list as it was." },
          { name: "children", type: "ReactNode", description: "The rows. Give each a key." },
        ]}
      />
      <PropsTable
        title="Text, Label, LabeledContent"
        rows={[
          { name: "Text children", type: "ReactNode", description: "The title." },
          { name: "Text subtitle", type: "ReactNode", description: "A second, secondary line." },
          { name: "Label children", type: "ReactNode", description: "The title." },
          { name: "Label icon", type: "ReactNode", description: "Drawn 20 px in the accent colour." },
          { name: "LabeledContent label", type: "ReactNode", description: "The title, at the leading edge." },
          { name: "LabeledContent value", type: "ReactNode", description: "The value, at the trailing edge; or pass it as children." },
        ]}
      />
      <PropsTable
        title="SwipeActions"
        rows={[
          { name: "trailing", type: "SwipeAction[]", description: "Revealed by a swipe to the left." },
          { name: "leading", type: "SwipeAction[]", description: "Revealed by a swipe to the right." },
          { name: "children", type: "ReactNode", description: "The row." },
        ]}
      />
      <PropsTable
        title="SwipeAction"
        rows={[
          { name: "label", type: "string", description: "Required. The button's title." },
          { name: "destructive", type: "boolean", description: "Red." },
          { name: "tint", type: "string", default: "gray", description: "The button's colour." },
          { name: "icon", type: "ReactNode", description: "Drawn with the label." },
          { name: "onClick", type: "() => void", description: "Runs when it is chosen." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The press shows after 190 ms held still; a move of 5.5 px along the scroll axis ends it with no action, and a release off the row does nothing. A{" "}
        <code>NavigationLink</code> row pushes on release and stays highlighted under the new page. A full swipe acts on the outermost action. Inside a
        NavigationPage the list scrolls with the page and sets its background; alone it scrolls itself.
      </p>
      <p>
        Rows are <code>role=&quot;listitem&quot;</code> in a <code>role=&quot;list&quot;</code> per section; row presses are buttons (links are anchors) for the
        keyboard. Under reduced motion rows, edit controls and swipes settle at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["List { Section(header:footer:) { } }.listStyle(.plain)", '<List variant="plain"><Section header footer>'],
          ["Form { }", "<Form>"],
          ["ForEach.onDelete / .onMove", "<Section onDelete onMove>"],
          ["\\.editMode / List(selection:)", "editing / selection onSelectionChange"],
          [".swipeActions(edge: .leading) { }", "<SwipeActions leading={[...]}>"],
          ['Label("Wi-Fi", systemImage:) / LabeledContent("Name", value:)', "<Label icon> / <LabeledContent label value>"],
          ['Toggle("Wi-Fi", isOn:)', "<Switch>Wi-Fi</Switch>"],
          ["Slider(...) minimumValueLabel: maximumValueLabel:", "<Slider minLabel maxLabel>"],
          ['Button("Delete", role: .destructive) in a List', "<Button destructive> (no variant: the row's press)"],
        ]}
      />
    </article>
  );
}

"use client";

import {
  Button,
  Form,
  Label,
  LabeledContent,
  Link,
  List,
  type ListStyle,
  NavigationLink,
  NavigationPage,
  type NavigationPageProps,
  NavigationStack,
  Section,
  SegmentedPicker,
  Slider,
  Stepper,
  SwipeActions,
  Text,
  Toggle,
  ToolbarItem,
} from "@adamexu/glass";
import { Archive, Bell, Flag, Folder, Moon, Star, Sun } from "lucide-react";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

const FOLDERS = ["Projects", "Receipts", "Recipes", "Travel", "Reading", "Music", "Photos", "Taxes"];

const STYLES: { value: ListStyle; label: string }[] = [
  { value: "insetGrouped", label: "Inset grouped" },
  { value: "grouped", label: "Grouped" },
  { value: "plain", label: "Plain" },
];

function folderPage(name: string): ReactElement<NavigationPageProps> {
  return (
    <NavigationPage title={name} titleDisplayMode="inline">
      <List>
        {Array.from({ length: 30 }, (_, i) => (
          <Text key={i}>Item {i + 1}</Text>
        ))}
      </List>
    </NavigationPage>
  );
}

function ListExample() {
  const [listStyle, setListStyle] = useState<ListStyle>("insetGrouped");
  const [editing, setEditing] = useState(false);
  const [folders, setFolders] = useState(FOLDERS);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [path, setPath] = useState<string[]>([]);

  const root = useMemo(
    () => (
      <NavigationPage title="Folders" toolbar={<ToolbarItem title={editing ? "Done" : "Edit"} onAction={() => setEditing((e) => !e)} />}>
        <List listStyle={listStyle} editMode={editing ? "active" : "inactive"} selection={selection} onSelectionChange={setSelection}>
          <Section header="Pinned">
            <SwipeActions key="starred" leading={[{ title: "Flag", tint: "#ff9500", icon: <Flag size={20} /> }]} trailing={[{ title: "Archive", icon: <Archive size={20} /> }]}>
              <Label title="Starred" icon={<Star size={20} />} />
            </SwipeActions>
            <Text key="alerts" subtitle="3 new today">
              Alerts
            </Text>
          </Section>
          <Section
            header="Folders"
            footer="Swipe a folder left to delete it."
            onDelete={(index) => setFolders((all) => all.filter((_, i) => i !== index))}
            onMove={(from, to) => setFolders((all) => move(all, from, to))}
          >
            {folders.map((name) => (
              <NavigationLink key={name} value={name}>
                <Label title={name} icon={<Folder size={20} />} />
              </NavigationLink>
            ))}
          </Section>
        </List>
      </NavigationPage>
    ),
    [editing, listStyle, selection, folders],
  );
  const destination = useCallback(folderPage, []);

  return (
    <Example
      backdrop="plain"
      code={`const [listStyle, setListStyle] = useState<ListStyle>("insetGrouped");
const [editing, setEditing] = useState(false);
const [folders, setFolders] = useState(["Projects", "Receipts", "Recipes", "Travel"]);
const [selection, setSelection] = useState<Set<string>>(new Set());

<NavigationPage title="Folders" toolbar={<ToolbarItem title={editing ? "Done" : "Edit"} onAction={() => setEditing(!editing)} />}>
  <List listStyle={listStyle} editMode={editing ? "active" : "inactive"} selection={selection} onSelectionChange={setSelection}>
    <Section header="Pinned">
      <SwipeActions
        key="starred"
        leading={[{ title: "Flag", tint: "#ff9500", icon: <Flag size={20} /> }]}
        trailing={[{ title: "Archive", icon: <Archive size={20} /> }]}
      >
        <Label title="Starred" icon={<Star size={20} />} />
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
        <NavigationLink key={name} value={name}>
          <Label title={name} icon={<Folder size={20} />} />
        </NavigationLink>
      ))}
    </Section>
  </List>
</NavigationPage>`}
    >
      <div className="example__row">
        <SegmentedPicker<ListStyle> aria-label="List style" fixed selection={listStyle} onChange={setListStyle} segments={STYLES} />
        <Button buttonStyle="glass" onClick={() => setFolders(FOLDERS)}>
          Reset
        </Button>
      </div>
      <Phone title="Folders">
        <NavigationStack root={root} destination={destination} path={path} onPathChange={(next) => setPath(next as string[])} />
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

const MODES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "auto", label: "Auto" },
];

function FormExample() {
  const [guests, setGuests] = useState(2);
  const root = useMemo(
    () => (
      <NavigationPage title="Settings">
        <Form>
          <Section header="Display">
            <SegmentedPicker key="mode" aria-label="Mode" defaultSelection="auto" segments={MODES} />
            <Toggle key="bold" defaultOn>
              <Text>Bold text</Text>
            </Toggle>
            <Slider key="brightness" aria-label="Brightness" defaultValue={0.5} minimumValueLabel={<Sun size={20} />} maximumValueLabel={<Moon size={20} />} />
          </Section>
          <Section header="Booking" footer="Rows hold their own controls.">
            <Stepper key="guests" value={guests} onChange={setGuests} in={[1, 8]}>
              <Text>Guests: {guests}</Text>
            </Stepper>
            <LabeledContent key="version" title="Version" value="0.1.0" />
            <Label key="alerts" title="Alerts" icon={<Bell size={20} />} />
          </Section>
          <Section>
            <Link key="help" destination="/docs">
              <Text>Help</Text>
            </Link>
            <Button key="reset">Reset settings</Button>
            <Button key="delete" role="destructive">
              Delete account
            </Button>
          </Section>
        </Form>
      </NavigationPage>
    ),
    [guests],
  );
  return (
    <Example
      backdrop="plain"
      code={`<NavigationPage title="Settings">
  <Form>
    <Section header="Display">
      <SegmentedPicker key="mode" aria-label="Mode" defaultSelection="auto"
        segments={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "auto", label: "Auto" }]} />
      <Toggle key="bold" defaultOn><Text>Bold text</Text></Toggle>
      <Slider key="brightness" aria-label="Brightness" defaultValue={0.5}
        minimumValueLabel={<Sun size={20} />} maximumValueLabel={<Moon size={20} />} />
    </Section>
    <Section header="Booking" footer="Rows hold their own controls.">
      <Stepper key="guests" value={guests} onChange={setGuests} in={[1, 8]}><Text>Guests: {guests}</Text></Stepper>
      <LabeledContent key="version" title="Version" value="0.1.0" />
      <Label key="alerts" title="Alerts" icon={<Bell size={20} />} />
    </Section>
    <Section>
      <Link key="help" destination="/docs"><Text>Help</Text></Link>
      <Button key="reset">Reset settings</Button>
      <Button key="delete" role="destructive">Delete account</Button>
    </Section>
  </Form>
</NavigationPage>`}
    >
      <Phone title="Settings">
        <NavigationStack root={root} />
      </Phone>
    </Example>
  );
}

export default function ListDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="List and Form"
        summary="Grouped rows in every iOS list style, with sections, swipe actions, delete, reorder and selection. A Form is an inset grouped List with form row metrics."
        importLine={`import { Form, Label, LabeledContent, List, NavigationLink, Section, SwipeActions, Text } from "@adamexu/glass";`}
      />

      <h2>List</h2>
      <p>
        Each child of a <code>Section</code> is a row; give every row a key. Press and hold a row, swipe one either way, delete with a swipe, or press Edit to
        delete, reorder and select. Removed rows fade while the rest close up. Inside a <code>NavigationPage</code> the list scrolls with the page under its bar,
        and a <code>NavigationLink</code> row pushes its value on the stack.
      </p>
      <ListExample />

      <h2>Form</h2>
      <p>
        What a row is depends on its element. A <code>Toggle</code>, <code>Slider</code>, <code>Stepper</code>, <code>SegmentedPicker</code> or a{" "}
        <code>Button</code> with a <code>buttonStyle</code> is drawn in the row and keeps its own touches. A <code>Button</code> with no style is the row&apos;s
        press in the accent colour (red with <code>role=&quot;destructive&quot;</code>), and a <code>Link</code> opens on release.
      </p>
      <FormExample />

      <h2>Props</h2>
      <PropsTable
        title="List"
        rows={[
          {
            name: "listStyle",
            type: '"automatic" | "insetGrouped" | "grouped" | "inset" | "plain" | "sidebar"',
            default: '"automatic"',
            description: "automatic is insetGrouped.",
          },
          { name: "editMode", type: '"inactive" | "active"', default: '"inactive"', description: "Minus or selection circles at the leading edge, reorder handles at the trailing." },
          { name: "selection", type: "ReadonlySet<string>", description: "Rows' keys. In edit mode each row has a circle." },
          { name: "onSelectionChange", type: "(next: Set<string>) => void", description: "Runs with the new selection." },
          { name: "idiom", type: '"phone" | "pad" | "duo"', default: "the page's stack's, else phone", description: "The device whose row metrics to use." },
          { name: "headerWeight", type: "400 | 600", default: "600", description: "400: headers lose their semibold, as a font set on the whole list does." },
          { name: "aria-label", type: "string", description: "Names the list." },
          { name: "className, style", type: "string, CSSProperties", description: "On the list element." },
          { name: "children", type: "ReactNode", description: "Section elements, or rows (loose rows are a section with no header)." },
        ]}
      />
      <p>
        <code>Form</code> takes the same props except <code>listStyle</code>: it is always insetGrouped, with form row metrics. Outside a NavigationPage a List
        fills its parent and scrolls itself.
      </p>
      <PropsTable
        title="Section"
        rows={[
          { name: "header", type: "ReactNode", description: "Above the rows." },
          { name: "footer", type: "ReactNode", description: "Below the rows." },
          { name: "onDelete", type: "(index: number) => void", description: "Adds swipe to delete and the minus circles. Remove the row from your data." },
          { name: "onMove", type: "(from: number, to: number) => void", description: "Reorder handles in edit mode; to is the index to insert before, in the list as it was." },
          { name: "children", type: "ReactNode", description: "The rows. Give each a key." },
        ]}
      />
      <PropsTable
        title="Text, Label, LabeledContent, NavigationLink"
        rows={[
          { name: "Text children", type: "ReactNode", description: "The title." },
          { name: "Text subtitle", type: "ReactNode", description: "A second, secondary line." },
          { name: "Label title", type: "ReactNode", description: "The title." },
          { name: "Label icon", type: "ReactNode", description: "Drawn in the accent colour; a 20 px Lucide icon fits." },
          { name: "LabeledContent title", type: "ReactNode", description: "The title, at the leading edge." },
          { name: "LabeledContent value", type: "ReactNode", description: "The value, at the trailing edge; or pass it as children." },
          { name: "NavigationLink value", type: "unknown", description: "Required. Pushed on the page's stack on release; the row gets a chevron." },
          { name: "NavigationLink disabled", type: "boolean", description: "Doesn't push." },
          { name: "NavigationLink children", type: "ReactNode", description: "The row's view: Text, Label or LabeledContent." },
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
          { name: "title", type: "string", description: "Required. The button's title." },
          { name: "role", type: '"destructive"', description: "Red." },
          { name: "tint", type: "string", default: "gray", description: "The button's colour." },
          { name: "icon", type: "ReactNode", description: "Drawn with the title." },
          { name: "onAction", type: "() => void", description: "Runs when it is chosen." },
        ]}
      />
      <p>
        A component of your own that is a row and keeps its own state (as a navigation-link Picker does) can give the row its press: a static{" "}
        <code>listRowKind(props)</code> returning <code>&quot;link&quot;</code> or <code>&quot;press&quot;</code>, and the action set on the{" "}
        <code>ListRowAction</code> context&apos;s ref.
      </p>

      <h2>Behaviour</h2>
      <p>
        The press shows after a short hold while the scroll view waits; a move along the scroll axis ends it with no action, and a release off the row does
        nothing. A <code>NavigationLink</code> row pushes on release and stays highlighted under the new page. A full swipe acts on the outermost action. Inside a
        NavigationPage the list scrolls with the page and sets its background; alone it scrolls itself.
      </p>
      <p>
        Each section&apos;s rows are a <code>role=&quot;list&quot;</code> of <code>role=&quot;listitem&quot;</code> rows.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["List { Section(header:footer:) { } }.listStyle(.plain)", '<List listStyle="plain"><Section header footer>'],
          ["Form { }", "<Form>"],
          ["ForEach.onDelete / .onMove", "<Section onDelete onMove>"],
          ["\\.editMode / List(selection:)", 'editMode="active" / selection onSelectionChange'],
          [".swipeActions(edge: .leading) { }", "<SwipeActions leading={[...]}>"],
          ['Label("Wi-Fi", systemImage:) / LabeledContent("Name", value:)', "<Label title icon> / <LabeledContent title value>"],
          ['Text("Title") with a second line', "<Text subtitle>"],
          ["NavigationLink(value:) in a List", "<NavigationLink value>"],
          ['Toggle("Wi-Fi", isOn:)', "<Toggle isOn onChange><Text>Wi-Fi</Text></Toggle>"],
          ["Slider(...) minimumValueLabel: maximumValueLabel:", "<Slider minimumValueLabel maximumValueLabel>"],
          ['Button("Delete", role: .destructive) in a List', '<Button role="destructive"> (no buttonStyle: the row\'s press)'],
          [".font(_:) on the List (headers lose semibold)", "headerWeight={400}"],
        ]}
      />
    </article>
  );
}

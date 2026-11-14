"use client";

import {
  ContextMenu,
  LabeledContent,
  List,
  Menu,
  MenuButton,
  MenuControlGroup,
  MenuDivider,
  MenuPicker,
  MenuSection,
  MenuToggle,
  NavigationPage,
  NavigationStack,
  Section,
  Submenu,
} from "@adamexu/glass";
import { Copy, Ellipsis, Heart, Pencil, Share, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { PresentationPhone } from "./PresentationPhone";

const FLAVORS = [
  { value: "Vanilla", title: "Vanilla" },
  { value: "Chocolate", title: "Chocolate" },
  { value: "Strawberry", title: "Strawberry" },
];

const HOLD = { width: 160, height: 44, borderRadius: 16, background: "rgb(230, 77, 77)", color: "#fff", display: "grid", placeItems: "center" } as const;

function Rich() {
  const [pinned, setPinned] = useState(true);
  const [last, setLast] = useState("nothing chosen");
  const act = (title: string) => () => setLast(title);
  return (
    <Example
      code={`const [pinned, setPinned] = useState(true);

<Menu label="Options">
  <MenuControlGroup size="medium">
    <MenuButton title="Copy" icon={<Copy size={20} />} action={() => setLast("Copy")} />
    <MenuButton title="Share" icon={<Share size={20} />} action={() => setLast("Share")} />
    <MenuButton title="Edit" icon={<Pencil size={20} />} action={() => setLast("Edit")} />
  </MenuControlGroup>
  <MenuButton title="Rename" icon={<Pencil size={20} />} action={() => setLast("Rename")} />
  <MenuButton title="Subtitled" subtitle="With a second line" icon={<Star size={20} />} action={() => setLast("Subtitled")} />
  <MenuToggle title="Pinned" icon={<Heart size={20} />} isOn={pinned} onChange={setPinned} />
  <MenuSection title="Sort">
    <MenuButton title="By Name" action={() => setLast("By Name")} />
    <MenuButton title="By Date" disabled />
  </MenuSection>
  <Submenu title="More" icon={<Ellipsis size={20} />}>
    <MenuButton title="One" icon={<Star size={20} />} action={() => setLast("One")} />
    <MenuButton title="Two" action={() => setLast("Two")} />
  </Submenu>
  <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={() => setLast("Delete")} />
</Menu>`}
    >
      <PresentationPhone title="Notes">
        <Menu label="Options">
          <MenuControlGroup size="medium">
            <MenuButton title="Copy" icon={<Copy size={20} />} action={act("Copy")} />
            <MenuButton title="Share" icon={<Share size={20} />} action={act("Share")} />
            <MenuButton title="Edit" icon={<Pencil size={20} />} action={act("Edit")} />
          </MenuControlGroup>
          <MenuButton title="Rename" icon={<Pencil size={20} />} action={act("Rename")} />
          <MenuButton title="Subtitled" subtitle="With a second line" icon={<Star size={20} />} action={act("Subtitled")} />
          <MenuToggle title="Pinned" icon={<Heart size={20} />} isOn={pinned} onChange={setPinned} />
          <MenuSection title="Sort">
            <MenuButton title="By Name" action={act("By Name")} />
            <MenuButton title="By Date" disabled />
          </MenuSection>
          <Submenu title="More" icon={<Ellipsis size={20} />}>
            <MenuButton title="One" icon={<Star size={20} />} action={act("One")} />
            <MenuButton title="Two" action={act("Two")} />
          </Submenu>
          <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={act("Delete")} />
        </Menu>
      </PresentationPhone>
      <span className="doc-readout">
        {last}, pinned = {String(pinned)}
      </span>
    </Example>
  );
}

function InAList() {
  const [flavor, setFlavor] = useState("Chocolate");
  const [last, setLast] = useState("nothing chosen");
  return (
    <Example
      code={`const flavors = [
  { value: "Vanilla", title: "Vanilla" },
  { value: "Chocolate", title: "Chocolate" },
  { value: "Strawberry", title: "Strawberry" },
];
const [flavor, setFlavor] = useState("Chocolate");

<NavigationStack
  root={
    <NavigationPage title="Controls">
      <List>
        <Section header="Menu">
          <Menu buttonStyle="none" label={<span style={{ color: "var(--list-accent)" }}>Options</span>}>
            <MenuButton title="Copy" icon={<Copy size={20} />} action={() => setLast("Copy")} />
            <MenuButton title="Share" icon={<Share size={20} />} action={() => setLast("Share")} />
            <MenuDivider />
            <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={() => setLast("Delete")} />
          </Menu>
          <LabeledContent title="Flavor">
            <MenuPicker options={flavors} selection={flavor} onChange={setFlavor} aria-label="Flavor" />
          </LabeledContent>
        </Section>
      </List>
    </NavigationPage>
  }
/>`}
    >
      <PresentationPhone title="Controls" bare>
        <NavigationStack
          root={
            <NavigationPage title="Controls">
              <List>
                <Section header="Menu">
                  <Menu buttonStyle="none" label={<span style={{ color: "var(--list-accent)" }}>Options</span>}>
                    <MenuButton title="Copy" icon={<Copy size={20} />} action={() => setLast("Copy")} />
                    <MenuButton title="Share" icon={<Share size={20} />} action={() => setLast("Share")} />
                    <MenuDivider />
                    <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={() => setLast("Delete")} />
                  </Menu>
                  <LabeledContent title="Flavor">
                    <MenuPicker options={FLAVORS} selection={flavor} onChange={setFlavor} aria-label="Flavor" />
                  </LabeledContent>
                </Section>
              </List>
            </NavigationPage>
          }
        />
      </PresentationPhone>
      <span className="doc-readout">
        {last}, flavor = &quot;{flavor}&quot;
      </span>
    </Example>
  );
}

function LongPress() {
  const [last, setLast] = useState("nothing chosen");
  return (
    <Example
      code={`<ContextMenu
  menu={
    <>
      <MenuButton title="Copy" icon={<Copy size={20} />} action={() => setLast("Copy")} />
      <MenuButton title="Share" icon={<Share size={20} />} action={() => setLast("Share")} />
      <MenuButton title="Favorite" icon={<Heart size={20} />} action={() => setLast("Favorite")} />
    </>
  }
>
  <div style={{ width: 160, height: 44, borderRadius: 16, background: "rgb(230, 77, 77)", color: "#fff", display: "grid", placeItems: "center" }}>
    Hold me
  </div>
</ContextMenu>`}
    >
      <PresentationPhone title="Cards" offset={7}>
        <ContextMenu
          menu={
            <>
              <MenuButton title="Copy" icon={<Copy size={20} />} action={() => setLast("Copy")} />
              <MenuButton title="Share" icon={<Share size={20} />} action={() => setLast("Share")} />
              <MenuButton title="Favorite" icon={<Heart size={20} />} action={() => setLast("Favorite")} />
            </>
          }
        >
          <div style={HOLD}>Hold me</div>
        </ContextMenu>
      </PresentationPhone>
      <span className="doc-readout">{last}</span>
    </Example>
  );
}

export default function MenuDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Menu"
        summary="Glass panels that grow out of their source. Press and slide straight onto a row to choose it, or tap to open and tap again. Also the context menu and the menu-style picker."
        importLine={`import { ContextMenu, Menu, MenuButton, MenuDivider, MenuPicker, MenuSection, MenuToggle, Submenu } from "@adamexu/glass";`}
      />

      <h2>Menu</h2>
      <p>
        A press on the source swells it and, lifted or held, opens the menu about 270 ms in (sooner on an iPad). The source goes round and the panel grows out of
        it, opening upward when there is no room below. A finger still down can slide on to a row and lift there to choose. The demos sit in a{" "}
        <code>PresentationRoot</code> over their phone frame (see Alert).
      </p>
      <Rich />
      <p>
        The items must be these components (or fragments of them): the menu reads their props and does not render your own wrapper components. The same tree can
        be passed as data with <code>items</code> (<code>MenuNode[]</code>). A submenu opens over its parent on a phone, with its title row going back, and beside
        it on an iPad; resting on its row half a second opens it too.
      </p>

      <h2>In a list, and MenuPicker</h2>
      <p>
        <code>buttonStyle=&quot;none&quot;</code> draws only the label, as a plain row button in research&apos;s demo app. <code>MenuPicker</code> shows the value and
        an up-down chevron in the accent colour; its menu checks the selection.
      </p>
      <InAList />

      <h2>ContextMenu</h2>
      <p>
        A long press lifts the content: it creeps up under the finger, and at 0.7 s the page dims and the panel grows under it (above it on an iPad). Lifted or
        moved before then, nothing happens. The finger can go on to a row and lift there.
      </p>
      <LongPress />

      <h2>Props</h2>
      <PropsTable
        title="Menu"
        rows={[
          { name: "label", type: "ReactNode", description: "The source's label. A string also names the menu." },
          { name: "children", type: "ReactNode", description: "The items: MenuButton, MenuToggle, MenuDivider, MenuSection, Submenu, MenuControlGroup." },
          { name: "items", type: "MenuNode[]", description: "The items as data, instead of children." },
          { name: "buttonStyle", type: "ButtonStyleName | \"none\"", default: '"glass"', description: "The source Button's style; none draws only the label." },
          { name: "tint, icon", type: "Button props", description: "The source Button's tint and icon." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', default: '"automatic"', description: "automatic: a menu that opens upward lists from the bottom." },
          { name: "align", type: '"center" | "trailing"', default: '"center"', description: "How the panel lines up with the source." },
          { name: "disabled", type: "boolean", default: "false", description: "The source doesn't open it." },
          { name: "renderSource", type: "(props: SourceProps) => ReactNode", description: "Draw your own source: spread the handlers, ref and aria attributes on it." },
          { name: "defaultOpen", type: "boolean", default: "false", description: "Open as soon as it is ready." },
          { name: "aria-label", type: "string", description: "The menu's label; a string label is used otherwise." },
          { name: "className, style", type: "string, CSSProperties", description: "On the source's box." },
        ]}
      />
      <PropsTable
        title="MenuButton"
        rows={[
          { name: "title", type: "string", description: "Required. The row's title." },
          { name: "action", type: "() => void", description: "Runs when it is chosen." },
          { name: "icon", type: "ReactNode", description: "The row's icon, or the cell's in a MenuControlGroup." },
          { name: "subtitle", type: "string", description: "A second line." },
          { name: "role", type: '"destructive" | "cancel"', description: "destructive draws it red." },
          { name: "disabled", type: "boolean", description: "Dimmed; can't be chosen." },
          { name: "keepOpen", type: "boolean", description: "Choosing it leaves the menu open." },
        ]}
      />
      <PropsTable
        title="MenuToggle"
        rows={[
          { name: "isOn", type: "boolean", description: "Required. Draws a check when on." },
          { name: "onChange", type: "(on: boolean) => void", description: "Runs with the new state when it is chosen." },
          { name: "title, icon, subtitle, disabled, keepOpen", type: "", description: "As MenuButton." },
        ]}
      />
      <PropsTable
        title="MenuSection, MenuDivider"
        rows={[
          { name: "title", type: "string", description: "MenuSection: a header over its items." },
          { name: "children", type: "ReactNode", description: "MenuSection: its items. MenuDivider takes no props: it draws a divider." },
        ]}
      />
      <PropsTable
        title="Submenu"
        rows={[
          { name: "title", type: "string", description: "Required. The row's title and the submenu's title." },
          { name: "icon", type: "ReactNode", description: "The row's icon." },
          { name: "disabled", type: "boolean", description: "Can't be opened." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', description: "As Menu." },
          { name: "children", type: "ReactNode", description: "Its items." },
        ]}
      />
      <PropsTable
        title="MenuControlGroup"
        rows={[
          { name: "size", type: '"small" | "medium"', default: '"medium"', description: "A row of cells: medium holds 3 (icon over title), small 4 (icons)." },
          { name: "children", type: "ReactNode", description: "MenuButton elements." },
        ]}
      />
      <PropsTable
        title="ContextMenu"
        rows={[
          { name: "children", type: "ReactNode", description: "Required. What a long press lifts." },
          { name: "menu", type: "ReactNode", description: "The items, as in Menu." },
          { name: "items", type: "MenuNode[]", description: "The items as data, instead of menu." },
          { name: "preview", type: "ReactNode", description: "Shown 240 x 160 in place of the lifted content." },
          { name: "disabled", type: "boolean", default: "false", description: "Doesn't open." },
          { name: "aria-label", type: "string", description: "The menu's label." },
          { name: "className, style", type: "string, CSSProperties", description: "On the content's box." },
        ]}
      />
      <PropsTable
        title="MenuPicker"
        rows={[
          { name: "options", type: "{ value: T; title: string; icon?: ReactNode; disabled?: boolean }[]", description: "Required. The choices." },
          { name: "selection", type: "T", description: "Required. The selected value." },
          { name: "onChange", type: "(value: T) => void", description: "Runs with the chosen value." },
          { name: "tint", type: "string", default: "accent blue", description: "The value and chevron's colour." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', default: '"fixed"', description: "As Menu." },
          { name: "disabled", type: "boolean", default: "false", description: "Doesn't open." },
          { name: "aria-label", type: "string", description: "Names the picker." },
        ]}
      />
      <PropsTable
        title="MenuAnchor"
        rows={[
          { name: "items", type: "MenuNode[]", description: "Required. The items." },
          { name: "children", type: "(source: SourceProps) => ReactNode", description: "Required. Your source: spread the handlers, ref and aria attributes on it." },
          { name: "order, align, disabled, aria-label", type: "", description: "As Menu." },
          { name: "anchor", type: "RefObject<HTMLElement | null>", description: "What the panel is placed against and grows from, when larger than the source." },
          { name: "openAfter", type: "number", description: "Touch-down to opening, in ms." },
          { name: "onMorph", type: "() => void", description: "Runs as it sets off." },
          { name: "keepFocus", type: "boolean", description: "Focus stays where it is (a text field's, with its selection)." },
          { name: "fadeOut", type: "boolean", description: "Goes by fading where it is, not back into its source." },
        ]}
      />

      <h2>Keyboard and accessibility</h2>
      <p>
        Enter, Space or ArrowDown on the source open the menu. ArrowUp, ArrowDown, Home and End walk the rows, letters find one, Enter or Space chooses, and Escape
        or Tab closes it, returning focus to the source. The panel is a <code>role=&quot;menu&quot;</code>; rows are <code>menuitem</code> or{" "}
        <code>menuitemcheckbox</code> with <code>aria-checked</code>; the source has <code>aria-haspopup=&quot;menu&quot;</code> and <code>aria-expanded</code>.
      </p>
      <p>
        Menus portal to the root of their <code>PresentationRoot</code>, or <code>document.body</code>, and are placed in its window. The glass targets Chromium.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ['Menu("Options") { Button(...) }', '<Menu label="Options"><MenuButton title action>'],
          ["Menu { } label: { } / .menuOrder(.fixed)", '<Menu renderSource={...}> / order="fixed"'],
          ["Button(title, role: .destructive) { } in a menu", '<MenuButton title role="destructive" action>'],
          ["Toggle(title, isOn:) in a menu", "<MenuToggle title isOn onChange>"],
          ['Divider() / Section("Title") in a menu', '<MenuDivider /> / <MenuSection title="Title">'],
          ['Menu("More") inside a menu', '<Submenu title="More">'],
          ["ControlGroup { }.controlGroupStyle(.compactMenu / .menu)", '<MenuControlGroup size="small" / "medium">'],
          [".contextMenu { } preview: { }", "<ContextMenu menu={...} preview={...}>"],
          ["Picker(selection:) { }.pickerStyle(.menu)", "<MenuPicker options selection onChange>"],
          [".buttonStyle(.plain) on a Menu in a List", '<Menu buttonStyle="none">'],
        ]}
      />
    </article>
  );
}

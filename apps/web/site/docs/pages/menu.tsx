"use client";

import {
  ContextMenu,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuPicker,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSection,
  MenuSeparator,
  Submenu,
} from "@adamexu/glass";
import { Archive, Copy, Ellipsis, Flag, Pencil, Share, Trash2 } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Choices() {
  const [preview, setPreview] = useState(true);
  const [sort, setSort] = useState("date");
  const [size, setSize] = useState("medium");
  return (
    <Example
      code={`const [preview, setPreview] = useState(true);
const [sort, setSort] = useState("date");
const [size, setSize] = useState("medium");

<Menu label="View">
  <MenuCheckboxItem checked={preview} onCheckedChange={setPreview}>Show preview</MenuCheckboxItem>
  <MenuRadioGroup title="Sort by" value={sort} onValueChange={setSort}>
    <MenuRadioItem value="date">Date</MenuRadioItem>
    <MenuRadioItem value="name">Name</MenuRadioItem>
    <MenuRadioItem value="size">Size</MenuRadioItem>
  </MenuRadioGroup>
</Menu>
<MenuPicker
  aria-label="Text size"
  value={size}
  onValueChange={setSize}
  options={[
    { value: "small", label: "Small" },
    { value: "medium", label: "Medium" },
    { value: "large", label: "Large" },
  ]}
/>`}
    >
      <div className="example__row">
        <Menu label="View">
          <MenuCheckboxItem checked={preview} onCheckedChange={setPreview}>
            Show preview
          </MenuCheckboxItem>
          <MenuRadioGroup title="Sort by" value={sort} onValueChange={setSort}>
            <MenuRadioItem value="date">Date</MenuRadioItem>
            <MenuRadioItem value="name">Name</MenuRadioItem>
            <MenuRadioItem value="size">Size</MenuRadioItem>
          </MenuRadioGroup>
        </Menu>
        <MenuPicker
          aria-label="Text size"
          value={size}
          onValueChange={setSize}
          options={[
            { value: "small", label: "Small" },
            { value: "medium", label: "Medium" },
            { value: "large", label: "Large" },
          ]}
        />
      </div>
      <span className="doc-readout">
        preview = {String(preview)}, sort = &quot;{sort}&quot;, size = &quot;{size}&quot;
      </span>
    </Example>
  );
}

export default function MenuDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Menu"
        summary="Glass panels that grow out of their trigger. Press and slide straight onto a row to choose it, or tap to open and tap again. Also the context menu and the menu-style picker."
        importLine={`import { ContextMenu, Menu, MenuItem, MenuPicker, MenuSection, MenuSeparator, Submenu } from "@adamexu/glass";`}
      />

      <h2>Menu</h2>
      <p>
        A press on the trigger swells it and, lifted or held, opens the menu about 270 ms in (sooner on an iPad). The trigger goes round and the panel grows out
        of it, top-aligned with it, opening upward when there is no room below. A finger still down can slide on to a row and lift there to choose.
      </p>
      <Example
        code={`<Menu label="Actions">
  <MenuGroup size="medium">
    <MenuItem icon={<Share />}>Share</MenuItem>
    <MenuItem icon={<Flag />}>Flag</MenuItem>
    <MenuItem icon={<Ellipsis />} keepOpen>More</MenuItem>
  </MenuGroup>
  <MenuItem icon={<Pencil />} subtitle="Change the title">Rename</MenuItem>
  <MenuItem icon={<Copy />}>Duplicate</MenuItem>
  <Submenu label="Move to" icon={<Archive />}>
    <MenuItem>Drafts</MenuItem>
    <MenuItem>Archive</MenuItem>
  </Submenu>
  <MenuSeparator />
  <MenuSection title="Danger">
    <MenuItem role="destructive" icon={<Trash2 />}>Delete</MenuItem>
  </MenuSection>
</Menu>`}
      >
        <Menu label="Actions">
          <MenuGroup size="medium">
            <MenuItem icon={<Share size={20} />}>Share</MenuItem>
            <MenuItem icon={<Flag size={20} />}>Flag</MenuItem>
            <MenuItem icon={<Ellipsis size={20} />} keepOpen>
              More
            </MenuItem>
          </MenuGroup>
          <MenuItem icon={<Pencil size={20} />} subtitle="Change the title">
            Rename
          </MenuItem>
          <MenuItem icon={<Copy size={20} />}>Duplicate</MenuItem>
          <Submenu label="Move to" icon={<Archive size={20} />}>
            <MenuItem>Drafts</MenuItem>
            <MenuItem>Archive</MenuItem>
          </Submenu>
          <MenuSeparator />
          <MenuSection title="Danger">
            <MenuItem role="destructive" icon={<Trash2 size={20} />}>
              Delete
            </MenuItem>
          </MenuSection>
        </Menu>
      </Example>
      <p>
        The items must be these components (or fragments of them): the menu reads its children&apos;s props and does not render your own wrapper components. A
        submenu opens over its parent on a phone, with its title row going back, and beside it on an iPad.
      </p>

      <h2>Checkboxes, radio groups and MenuPicker</h2>
      <p>
        <code>MenuPicker</code> shows the value and an up-down chevron; its menu checks the selection.
      </p>
      <Choices />

      <h2>ContextMenu</h2>
      <p>
        A long press lifts the content: it creeps up under the finger, and at 0.7 s the page dims and the panel grows under it (above it on an iPad). Lifted or
        moved before then, nothing happens. A secondary click, the context-menu key or Shift+F10 open it at once. Clicks on the content pass through.
      </p>
      <Example
        code={`<ContextMenu
  aria-label="Card actions"
  menu={
    <>
      <MenuItem icon={<Copy />}>Copy</MenuItem>
      <MenuItem icon={<Share />}>Share</MenuItem>
      <MenuItem role="destructive" icon={<Trash2 />}>Delete</MenuItem>
    </>
  }
>
  <div className="card">
    <strong>Weekly notes</strong>
    <span>Long press or right click</span>
  </div>
</ContextMenu>`}
      >
        <ContextMenu
          aria-label="Card actions"
          menu={
            <>
              <MenuItem icon={<Copy size={20} />}>Copy</MenuItem>
              <MenuItem icon={<Share size={20} />}>Share</MenuItem>
              <MenuItem role="destructive" icon={<Trash2 size={20} />}>
                Delete
              </MenuItem>
            </>
          }
        >
          <div className="doc-card">
            <strong>Weekly notes</strong>
            <span>Long press or right click</span>
          </div>
        </ContextMenu>
      </Example>

      <h2>Props</h2>
      <PropsTable
        title="Menu"
        rows={[
          { name: "label", type: "ReactNode", description: "Drawn as a Button. A string label also names the menu." },
          { name: "variant, size, tint, icon", type: "Button props", default: 'variant "glass"', description: "That Button's style." },
          { name: "trigger", type: "ReactElement", description: "Your own trigger instead: cloned with the handlers, ref and aria attributes." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', default: '"automatic"', description: "automatic: a menu that opens upward lists from the bottom." },
          { name: "align", type: '"center" | "trailing"', default: '"center"', description: "How the panel lines up with the trigger." },
          { name: "disabled", type: "boolean", default: "false", description: "The trigger doesn't open it." },
          { name: "aria-label", type: "string", description: "The menu's label; a string label is used otherwise." },
          { name: "open, defaultOpen, onOpenChange", type: "boolean, boolean, (open) => void", description: "Controlled or uncontrolled open state." },
          { name: "className, style", type: "string, CSSProperties", description: "On the trigger's box." },
          { name: "children", type: "ReactNode", description: "MenuItem, MenuCheckboxItem, MenuRadioGroup, MenuSection, MenuSeparator, Submenu, MenuGroup." },
        ]}
      />
      <PropsTable
        title="MenuItem"
        rows={[
          { name: "children", type: "ReactNode", description: "The title." },
          { name: "onSelect", type: "() => void", description: "Runs when it is chosen." },
          { name: "icon", type: "ReactNode", description: "The row's icon, or the cell's in a MenuGroup." },
          { name: "subtitle", type: "ReactNode", description: "A second line." },
          { name: "role", type: '"destructive"', description: "Draws it red." },
          { name: "disabled", type: "boolean", description: "Dimmed; can't be chosen." },
          { name: "keepOpen", type: "boolean", description: "Choosing it leaves the menu open." },
          { name: "textValue", type: "string", description: "What type-ahead and an icon-only cell's label read when the title isn't a string." },
        ]}
      />
      <PropsTable
        title="MenuCheckboxItem"
        rows={[
          { name: "checked", type: "boolean", description: "Required. Draws a checkmark." },
          { name: "onCheckedChange", type: "(checked: boolean) => void", description: "Runs with the new state when it is chosen." },
          { name: "children, icon, subtitle, disabled, keepOpen, textValue", type: "", description: "As MenuItem." },
        ]}
      />
      <PropsTable
        title="MenuRadioGroup"
        rows={[
          { name: "value", type: "string", description: "Required. The checked item's value." },
          { name: "onValueChange", type: "(value: string) => void", description: "Runs with the chosen item's value." },
          { name: "title", type: "string", description: "Shown as a section header." },
          { name: "children", type: "ReactNode", description: "MenuRadioItem elements." },
        ]}
      />
      <PropsTable
        title="MenuRadioItem"
        rows={[
          { name: "value", type: "string", description: "Required. Its value in the group." },
          { name: "children, icon, subtitle, disabled, textValue", type: "", description: "As MenuItem." },
        ]}
      />
      <PropsTable
        title="MenuSection, MenuSeparator"
        rows={[
          { name: "title", type: "string", description: "MenuSection: a header over its items." },
          { name: "children", type: "ReactNode", description: "MenuSection: its items. MenuSeparator takes no props: it draws a divider." },
        ]}
      />
      <PropsTable
        title="Submenu"
        rows={[
          { name: "label", type: "ReactNode", description: "Required. The row's title and the submenu's title." },
          { name: "icon", type: "ReactNode", description: "The row's icon." },
          { name: "disabled", type: "boolean", description: "Can't be opened." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', description: "As Menu." },
          { name: "textValue", type: "string", description: "For type-ahead when the label isn't a string." },
          { name: "children", type: "ReactNode", description: "Its items." },
        ]}
      />
      <PropsTable
        title="MenuGroup"
        rows={[
          { name: "size", type: '"small" | "medium"', default: '"medium"', description: "A row of cells: medium holds 3 (icon over title), small 4 (icons). The rest go on as rows." },
          { name: "children", type: "ReactNode", description: "MenuItem elements." },
        ]}
      />
      <PropsTable
        title="ContextMenu"
        rows={[
          { name: "children", type: "ReactNode", description: "Required. What a long press lifts." },
          { name: "menu", type: "ReactNode", description: "Required. The items, as in Menu." },
          { name: "preview", type: "ReactNode", description: "Shown 240 x 160 in place of the lifted content." },
          { name: "disabled", type: "boolean", description: "Doesn't open." },
          { name: "aria-label", type: "string", description: "The menu's label." },
          { name: "open, defaultOpen, onOpenChange", type: "boolean, boolean, (open) => void", description: "Controlled or uncontrolled open state." },
          { name: "className, style", type: "string, CSSProperties", description: "On the content's box." },
        ]}
      />
      <PropsTable
        title="MenuPicker"
        rows={[
          { name: "options", type: "{ value: T; label: string; icon?: ReactNode; disabled?: boolean }[]", description: "Required. The choices." },
          { name: "value", type: "T extends string", description: "Controlled selection." },
          { name: "defaultValue", type: "T", default: "the first option", description: "Initial selection when uncontrolled." },
          { name: "onValueChange", type: "(value: T) => void", description: "Runs with the chosen value." },
          { name: "tint", type: "string", default: "accent blue", description: "The trigger's colour." },
          { name: "order", type: '"automatic" | "fixed" | "priority"', default: '"fixed"', description: "As Menu." },
          { name: "disabled", type: "boolean", default: "false", description: "Doesn't open." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
          { name: "aria-label", type: "string", description: "Names the picker." },
          { name: "open, defaultOpen, onOpenChange", type: "boolean, boolean, (open) => void", description: "Controlled or uncontrolled open state." },
          { name: "className, style", type: "string, CSSProperties", description: "On the trigger." },
        ]}
      />

      <h2>Keyboard and accessibility</h2>
      <p>
        Enter, Space or ArrowDown on the trigger open the menu. ArrowUp, ArrowDown, Home and End walk the rows, letters find one, Enter or Space chooses,
        ArrowRight opens a submenu and ArrowLeft leaves it, and Escape or Tab closes it, returning focus to the trigger. The panel is a labelled{" "}
        <code>role=&quot;menu&quot;</code>; rows are <code>menuitem</code>, <code>menuitemcheckbox</code> or <code>menuitemradio</code> with{" "}
        <code>aria-checked</code>; the trigger has <code>aria-haspopup=&quot;menu&quot;</code>, <code>aria-expanded</code> and <code>aria-controls</code>.
      </p>
      <p>
        Menus portal to <code>document.body</code> and share the presentations&apos; fallbacks and reduced motion. Under <code>fallback=&quot;none&quot;</code> the
        panel is drawn opaque, since a menu over the page needs a backing to be read.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ['Menu("Options") { Button(...) }', '<Menu label="Options"><MenuItem onSelect>'],
          ["Menu { } label: { } / .menuOrder(.fixed)", '<Menu trigger={...}> / order="fixed"'],
          ["Button(role: .destructive) in a menu", '<MenuItem role="destructive">'],
          ["Toggle(isOn:) in a menu", "<MenuCheckboxItem checked onCheckedChange>"],
          ["Picker(selection:) inside a menu (inline)", "<MenuRadioGroup value onValueChange> + <MenuRadioItem>"],
          ['Divider() / Section("Title") in a menu', '<MenuSeparator /> / <MenuSection title="Title">'],
          ['Menu("More") inside a menu', '<Submenu label="More">'],
          ["ControlGroup { }.controlGroupStyle(.compactMenu / .menu)", '<MenuGroup size="small" / "medium">'],
          [".contextMenu { } preview: { }", "<ContextMenu menu={...} preview={...}>"],
          ["Picker(selection:).pickerStyle(.menu)", "<MenuPicker options value onValueChange>"],
        ]}
      />
    </article>
  );
}

"use client";

import { ColorPicker, DatePicker, Form, NavigationPage, NavigationPicker, NavigationStack, Section, WheelPicker } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

const START = new Date(2026, 10, 14, 9, 30);

const fmt = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

function Dates() {
  const [date, setDate] = useState(START);
  return (
    <Example
      backdrop="plain"
      code={`const [date, setDate] = useState(new Date(2026, 10, 14, 9, 30));

<DatePicker label="Starts" value={date} onValueChange={setDate} />
<DatePicker label="Day" variant="graphical" components="date" value={date} onValueChange={setDate} labelHidden />`}
    >
      <div className="doc-stack">
        <DatePicker label="Starts" value={date} onValueChange={setDate} />
        <DatePicker label="Day" variant="graphical" components="date" value={date} onValueChange={setDate} labelHidden />
        <span className="doc-readout">{fmt(date)}</span>
      </div>
    </Example>
  );
}

function Wheels() {
  const [size, setSize] = useState("m");
  const [color, setColor] = useState("#ff5a1f");
  return (
    <Example
      backdrop="plain"
      code={`const [size, setSize] = useState("m");
const [color, setColor] = useState("#ff5a1f");

<WheelPicker
  aria-label="Size"
  value={size}
  onValueChange={setSize}
  options={[
    { value: "xs", label: "Extra small" },
    { value: "s", label: "Small" },
    { value: "m", label: "Medium" },
    { value: "l", label: "Large" },
    { value: "xl", label: "Extra large" },
  ]}
/>
<ColorPicker label="Accent" value={color} onValueChange={setColor} />
<DatePicker label="Alarm" variant="wheel" components="hourAndMinute" defaultValue={new Date(2026, 10, 14, 7, 0)} />`}
    >
      <div className="doc-stack">
        <WheelPicker
          aria-label="Size"
          value={size}
          onValueChange={setSize}
          options={[
            { value: "xs", label: "Extra small" },
            { value: "s", label: "Small" },
            { value: "m", label: "Medium" },
            { value: "l", label: "Large" },
            { value: "xl", label: "Extra large" },
          ]}
        />
        <ColorPicker label="Accent" value={color} onValueChange={setColor} />
        <DatePicker label="Alarm" variant="wheel" components="hourAndMinute" defaultValue={new Date(2026, 10, 14, 7, 0)} />
        <span className="doc-readout">
          size = &quot;{size}&quot;, color = &quot;{color}&quot;
        </span>
      </div>
    </Example>
  );
}

function Navigation() {
  const [sort, setSort] = useState("date");
  return (
    <Example
      backdrop="plain"
      code={`const [sort, setSort] = useState("date");

<NavigationStack>
  <NavigationPage title="Settings">
    <Form>
      <Section header="Library">
        <NavigationPicker
          key="sort"
          label="Sort by"
          value={sort}
          onValueChange={setSort}
          options={[
            { value: "date", label: "Date added" },
            { value: "name", label: "Name" },
            { value: "size", label: "Size" },
          ]}
        />
        <NavigationPicker
          key="view"
          label="View"
          title="Default view"
          defaultValue="grid"
          options={[
            { value: "grid", label: "Grid" },
            { value: "list", label: "List" },
            { value: "columns", label: "Columns", disabled: true },
          ]}
        />
      </Section>
    </Form>
  </NavigationPage>
</NavigationStack>`}
    >
      <Phone title="Settings">
        <NavigationStack aria-label="Settings">
          <NavigationPage title="Settings">
            <Form>
              <Section header="Library">
                <NavigationPicker
                  key="sort"
                  label="Sort by"
                  value={sort}
                  onValueChange={setSort}
                  options={[
                    { value: "date", label: "Date added" },
                    { value: "name", label: "Name" },
                    { value: "size", label: "Size" },
                  ]}
                />
                <NavigationPicker
                  key="view"
                  label="View"
                  title="Default view"
                  defaultValue="grid"
                  options={[
                    { value: "grid", label: "Grid" },
                    { value: "list", label: "List" },
                    { value: "columns", label: "Columns", disabled: true },
                  ]}
                />
              </Section>
            </Form>
          </NavigationPage>
        </NavigationStack>
      </Phone>
    </Example>
  );
}

export default function PickersDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Pickers"
        summary="DatePicker, ColorPicker, WheelPicker and NavigationPicker: the SwiftUI pickers with their pop-ups, calendar, wheels and pushed option list."
        importLine={`import { ColorPicker, DatePicker, NavigationPicker, WheelPicker } from "@adamexu/glass";`}
      />

      <h2>DatePicker</h2>
      <p>
        <code>compact</code> (the default) is the label and one or two pills; a pill pops up a glass panel with the calendar or a time wheel, growing from the pill on
        a spring. <code>graphical</code> is the month in place: swipe it or step it with the arrows, and the title opens month and year wheels.{" "}
        <code>wheel</code> is the columns in place.
      </p>
      <Dates />
      <p>
        &quot;Today&quot; is read from the clock (<code>new Date()</code>); to pin it in a test or demo, fake the clock. Names, column order, the first weekday and 12
        or 24 hours come from <code>locale</code>, the browser&apos;s by default.
      </p>

      <h2>WheelPicker and ColorPicker</h2>
      <p>
        A wheel is one column of options on a cylinder. A finger or mouse drags it one to one past a 10 px gate and flings it on lift, a tap on a row turns it
        there, and past an end it rubber-bands. A notched mouse wheel turns one row per notch; a trackpad follows and rests on the nearest row 120 ms after it
        stops. The colour well opens a sheet on a phone and a popover beside it on an iPad, with a grid, a spectrum, sliders, opacity, saved colours and
        Chrome&apos;s eyedropper.
      </p>
      <Wheels />

      <h2>NavigationPicker</h2>
      <p>
        A row of a List or Form inside a NavigationStack: the label, the selected option and a chevron. Pressing it pushes an inline-titled page of the options
        with a check on the selection; picking another selects it and goes back. The stack draws that page itself, so no <code>destination</code> is needed.
      </p>
      <Navigation />

      <h2>Props</h2>
      <PropsTable
        title="DatePicker"
        rows={[
          { name: "value", type: "Date", description: "Controlled date." },
          { name: "defaultValue", type: "Date", default: "now", description: "Initial date when uncontrolled." },
          { name: "onValueChange", type: "(date: Date) => void", description: "A day picked, a wheel come to rest." },
          { name: "components", type: '"date" | "hourAndMinute" | "dateAndTime"', default: '"dateAndTime"', description: "What it picks." },
          { name: "variant", type: '"compact" | "graphical" | "wheel"', default: '"compact"', description: "graphical with hourAndMinute draws compact." },
          { name: "min, max", type: "Date", description: "The range." },
          { name: "locale", type: "string", default: "the browser's", description: "BCP 47: names, column order, first weekday, 12 or 24 hours." },
          { name: "tint", type: "string", description: "The accent: today, the open pill, the calendar's chevrons." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "label", type: "ReactNode", description: "The row's label, or pass it as children." },
          { name: "labelHidden", type: "boolean", default: "false", description: "Not drawn; still names the control." },
          { name: "name", type: "string", description: 'A hidden input in local ISO 8601: "YYYY-MM-DD", "HH:MM" or "YYYY-MM-DDTHH:MM" by components.' },
          { name: "id, aria-*, className, style", type: "", description: 'On the role="group" root, labelled by the label.' },
        ]}
      />
      <PropsTable
        title="ColorPicker"
        rows={[
          { name: "value", type: "string", description: '"#RRGGBB", "#RRGGBBAA" or "color(display-p3 r g b / a)"; "#RGB" and "rgb()" are read too.' },
          { name: "defaultValue", type: "string", default: "accent blue", description: "Initial colour when uncontrolled." },
          { name: "onValueChange", type: "(color: string) => void", description: '"#RRGGBB" ("#RRGGBBAA" when not opaque), or color(display-p3 ...) past sRGB.' },
          { name: "supportsOpacity", type: "boolean", default: "true", description: "Shows the opacity track." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "label", type: "ReactNode", description: "The row's label, or pass it as children." },
          { name: "labelHidden", type: "boolean", default: "false", description: "Not drawn; still names the well." },
          { name: "name", type: "string", description: "A hidden input holding the value as onValueChange gives it." },
          { name: "open, defaultOpen, onOpenChange", type: "boolean, boolean, (open) => void", description: "Controlled or uncontrolled open state of the sheet or popover." },
          { name: "aria-*, id, className, style", type: "", description: "aria-label and aria-labelledby name the well; id, className and style go on the row." },
        ]}
      />
      <PropsTable
        title="WheelPicker"
        rows={[
          { name: "options", type: "{ value: T; label: string }[]", description: "Required. The rows." },
          { name: "value", type: "T extends string", description: "Controlled selection." },
          { name: "defaultValue", type: "T", default: "the first option", description: "Initial selection when uncontrolled." },
          { name: "onValueChange", type: "(value: T) => void", description: "Once, when the wheel comes to rest on another option." },
          { name: "width", type: "number", default: "330 phone, 320 iPad", description: "The wheel's width." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
          { name: "aria-*, id, className, style", type: "", description: "aria-label names the column; id, className and style go on the wheel." },
        ]}
      />
      <PropsTable
        title="NavigationPicker"
        rows={[
          { name: "label", type: "ReactNode", description: "Required. The row's title." },
          { name: "title", type: "string", default: "the label", description: "The pushed page's title (the label when it is a string)." },
          { name: "options", type: "{ value: T; label: string; disabled?: boolean }[]", description: "Required. The choices." },
          { name: "value", type: "T extends string", description: "Controlled selection." },
          { name: "defaultValue", type: "T", default: "the first option", description: "Initial selection when uncontrolled." },
          { name: "onValueChange", type: "(value: T) => void", description: "Runs with the picked value." },
          { name: "disabled", type: "boolean", default: "false", description: "The row doesn't push." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
        ]}
      />

      <h2>Keyboard and accessibility</h2>
      <ul>
        <li>A wheel column is a <code>spinbutton</code>: ArrowUp and ArrowDown step, PageUp and PageDown step five, Home and End go to the ends.</li>
        <li>
          The calendar&apos;s days are a <code>grid</code> of <code>gridcell</code> buttons with one tab stop: arrows move a day or a week, Home and End go to the
          week&apos;s ends, PageUp and PageDown a month, Enter and Space pick.
        </li>
        <li>
          A compact pill has <code>aria-haspopup=&quot;dialog&quot;</code> and <code>aria-expanded</code>; a tap outside or Escape closes its panel and focus goes back
          to the pill. The colour grid is a <code>listbox</code>, the spectrum and every track are <code>slider</code>s.
        </li>
        <li>
          Pop-ups are presentation glass, with the presentations&apos; fallbacks. Under reduced motion they appear and go at once, pages turn at once and wheels
          settle at once (a wheel still follows the finger).
        </li>
        <li>While a NavigationPicker&apos;s page is shown, the stack&apos;s path holds an opaque entry for it.</li>
      </ul>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Picker(selection:).pickerStyle(.navigationLink) in a Form", "<NavigationPicker label options value onValueChange>"],
          ["Picker(selection:).pickerStyle(.wheel)", "<WheelPicker options value onValueChange>"],
          ["DatePicker(_:selection:in:displayedComponents:)", "<DatePicker value onValueChange min max components>"],
          [".datePickerStyle(.compact / .graphical / .wheel)", 'variant="compact" / "graphical" / "wheel"'],
          ["displayedComponents: [.date, .hourAndMinute]", 'components="dateAndTime" (or "date", "hourAndMinute")'],
          [".environment(\\.locale, Locale(identifier:)) on a DatePicker", "locale"],
          ["ColorPicker(_:selection:supportsOpacity:)", "<ColorPicker value onValueChange supportsOpacity>"],
        ]}
      />
    </article>
  );
}

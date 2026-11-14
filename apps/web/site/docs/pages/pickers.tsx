"use client";

import { ColorPicker, DatePicker, Form, NavigationPage, NavigationStack, Picker, pickerDestination, PresentationRoot, Section, Text } from "@adamexu/glass";
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

const FLAVORS = ["Vanilla", "Chocolate", "Strawberry"];

const fmt = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

function PickerPhone({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!frame) return;
    const update = () => setSize((s) => (s && s.width === frame.clientWidth && s.height === frame.clientHeight ? s : { width: frame.clientWidth, height: frame.clientHeight }));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame]);
  const win = useMemo(() => (size ? { ...size, x: 0, y: 0 } : undefined), [size]);
  return (
    <Phone>
      <div ref={setFrame} className="doc-phone__frame">
        {win ? (
          <PresentationRoot idiom="phone" window={win} root={frame}>
            {children}
          </PresentationRoot>
        ) : null}
      </div>
    </Phone>
  );
}

function Stack({ title, children }: { title: string; children: ReactNode }) {
  const destination = useCallback((value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />, []);
  return <NavigationStack root={<NavigationPage title={title}>{children}</NavigationPage>} destination={destination as never} />;
}

const STACK_CODE = `const destination = (value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />;

<PresentationRoot idiom="phone" window={{ width, height, x: 0, y: 0 }} root={frame}>
  <NavigationStack
    destination={destination}
    root={
      <NavigationPage title="Pickers">
        <Form>`;
const STACK_END = `        </Form>
      </NavigationPage>
    }
  />
</PresentationRoot>`;

function Styles() {
  const [segment, setSegment] = useState("Vanilla");
  const [menu, setMenu] = useState("Chocolate");
  const [navigation, setNavigation] = useState("Strawberry");
  return (
    <Example
      backdrop="plain"
      code={`${STACK_CODE}
          <Section header="Segmented">
            <Picker title="Flavor" options={FLAVORS} selection={segment} onChange={setSegment} pickerStyle="segmented" />
          </Section>
          <Section header="Menu & Navigation">
            <Picker title="Menu Picker" options={FLAVORS} selection={menu} onChange={setMenu} pickerStyle="menu" />
            <Picker title="Navigation Picker" options={FLAVORS} selection={navigation} onChange={setNavigation} pickerStyle="navigationLink" />
          </Section>
          <Section header="Wheel">
            <Picker title="Flavor" options={FLAVORS} defaultSelection="Chocolate" pickerStyle="wheel" />
          </Section>
${STACK_END}`}
    >
      <PickerPhone>
        <Stack title="Pickers">
          <Form>
            <Section header="Segmented">
              <Picker title="Flavor" options={FLAVORS} selection={segment} onChange={setSegment} pickerStyle="segmented" />
            </Section>
            <Section header="Menu & Navigation">
              <Picker title="Menu Picker" options={FLAVORS} selection={menu} onChange={setMenu} pickerStyle="menu" />
              <Picker title="Navigation Picker" options={FLAVORS} selection={navigation} onChange={setNavigation} pickerStyle="navigationLink" />
            </Section>
            <Section header="Wheel">
              <Picker title="Flavor" options={FLAVORS} defaultSelection="Chocolate" pickerStyle="wheel" />
            </Section>
          </Form>
        </Stack>
      </PickerPhone>
      <span className="doc-readout">
        {segment}, {menu}, {navigation}
      </span>
    </Example>
  );
}

function Dates() {
  const [date, setDate] = useState(() => new Date());
  return (
    <Example
      backdrop="plain"
      code={`const [date, setDate] = useState(() => new Date());

${STACK_CODE}
          <Section header="Date Picker">
            <DatePicker selection={date} onChange={setDate}>
              <Text>Date & Time</Text>
            </DatePicker>
            <DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="graphical">
              <Text>Calendar</Text>
            </DatePicker>
          </Section>
          <Section header="Wheels">
            <DatePicker selection={date} onChange={setDate} displayedComponents="hourAndMinute" datePickerStyle="wheel">
              <Text>Time</Text>
            </DatePicker>
          </Section>
${STACK_END}`}
    >
      <PickerPhone>
        <Stack title="Pickers">
          <Form>
            <Section header="Date Picker">
              <DatePicker selection={date} onChange={setDate}>
                <Text>Date &amp; Time</Text>
              </DatePicker>
              <DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="graphical">
                <Text>Calendar</Text>
              </DatePicker>
            </Section>
            <Section header="Wheels">
              <DatePicker selection={date} onChange={setDate} displayedComponents="hourAndMinute" datePickerStyle="wheel">
                <Text>Time</Text>
              </DatePicker>
            </Section>
          </Form>
        </Stack>
      </PickerPhone>
      <span className="doc-readout">{fmt(date)}</span>
    </Example>
  );
}

function Colors() {
  const [color, setColor] = useState("#0088FF");
  return (
    <Example
      backdrop="plain"
      code={`const [color, setColor] = useState("#0088FF");

${STACK_CODE}
          <Section header="Color Picker">
            <ColorPicker selection={color} onChange={setColor}>
              <Text>Color</Text>
            </ColorPicker>
            <ColorPicker defaultSelection="#FF2D55" supportsOpacity={false}>
              <Text>No opacity</Text>
            </ColorPicker>
          </Section>
${STACK_END}`}
    >
      <PickerPhone>
        <Stack title="Pickers">
          <Form>
            <Section header="Color Picker">
              <ColorPicker selection={color} onChange={setColor}>
                <Text>Color</Text>
              </ColorPicker>
              <ColorPicker defaultSelection="#FF2D55" supportsOpacity={false}>
                <Text>No opacity</Text>
              </ColorPicker>
            </Section>
          </Form>
        </Stack>
      </PickerPhone>
      <span className="doc-readout">color = &quot;{color}&quot;</span>
    </Example>
  );
}

export default function PickersDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Pickers"
        summary="Picker in its segmented, menu, navigation-link and wheel styles, DatePicker and ColorPicker: the SwiftUI pickers with their pop-ups, calendar, wheels and pushed option list."
        importLine={`import { ColorPicker, DatePicker, Picker, pickerDestination } from "@adamexu/glass";`}
      />

      <h2>Where they live</h2>
      <p>
        Pickers are rows of a <code>Form</code> or <code>List</code> inside a <code>NavigationStack</code>, as in SwiftUI. Two things set them up:
      </p>
      <ul>
        <li>
          A navigation-link Picker pushes a value; give the stack a <code>destination</code> that tries <code>pickerDestination(value)</code> first.
        </li>
        <li>
          Pop-ups, sheets and popovers go through <code>PresentationRoot</code>. Its <code>idiom</code> picks a phone&apos;s sheet or an iPad&apos;s popover, and{" "}
          <code>window</code> and <code>root</code> keep them inside an embedded screen like the ones here. Without one they cover the browser window, and its width
          picks the idiom.
        </li>
      </ul>

      <h2>Picker</h2>
      <p>
        <code>segmented</code> is a SegmentedPicker; <code>menu</code> (and <code>automatic</code>) is the title and a menu button that opens the glass menu;{" "}
        <code>navigationLink</code> is a row with the selection and a chevron that pushes an inline-titled page of the options, a check on the selection, where
        picking another selects it and goes back; <code>wheel</code> is one column on a cylinder.
      </p>
      <Styles />

      <h2>DatePicker</h2>
      <p>
        <code>compact</code> (the default) is the label and one or two pills; a pill pops up a glass panel with the calendar or a time wheel, growing from the pill on
        a spring. <code>graphical</code> is the month in place: swipe it or step it with the arrows, and the title opens month and year wheels; with{" "}
        <code>dateAndTime</code> a Time row and pill sit under it. <code>wheel</code> is the columns in place.
      </p>
      <Dates />
      <p>
        &quot;Today&quot; is read from the clock; pass <code>now</code> to pin it. Names, column order, the first weekday and 12 or 24 hours come from{" "}
        <code>locale</code>, the browser&apos;s by default.
      </p>
      <p>
        A wheel drags one to one with a finger or mouse past a 10 px gate and flings on lift; a tap on a row turns it there, and past an end it rubber-bands. A
        notched mouse wheel turns one row per notch; a trackpad follows and rests on the nearest row 120 ms after it stops.
      </p>

      <h2>ColorPicker</h2>
      <p>
        The label and a well (a swatch in a rainbow ring). The well opens a sheet on a phone and a popover beside it on an iPad, with Grid, Spectrum and Sliders
        tabs, opacity, saved colours and Chrome&apos;s eyedropper. <code>onChange</code> gives <code>#RRGGBB</code> (<code>#RRGGBBAA</code> when not opaque), or{" "}
        <code>color(display-p3 ...)</code> past sRGB.
      </p>
      <Colors />

      <h2>Props</h2>
      <PropsTable
        title="Picker"
        rows={[
          { name: "title", type: "string", description: "Required. The row's label, the pushed page's title, the accessible name." },
          { name: "options", type: "string[]", description: "Required. The choices." },
          { name: "selection", type: "string", description: "Controlled selection." },
          { name: "defaultSelection", type: "string", default: "the first option", description: "Initial selection when uncontrolled." },
          { name: "onChange", type: "(value: string) => void", description: "Runs with the picked option." },
          { name: "pickerStyle", type: '"automatic" | "segmented" | "menu" | "navigationLink" | "wheel"', default: '"automatic"', description: "automatic is menu." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "tint", type: "string", description: "The menu style's button." },
        ]}
      />
      <PropsTable
        title="DatePicker"
        rows={[
          { name: "children", type: "ReactNode", description: "The row's label (or pass label)." },
          { name: "label", type: "ReactNode", description: "The row's label, if not children." },
          { name: "selection", type: "Date", description: "Controlled date." },
          { name: "defaultSelection", type: "Date", default: "now", description: "Initial date when uncontrolled." },
          { name: "onChange", type: "(date: Date) => void", description: "A day picked, a wheel come to rest." },
          { name: "displayedComponents", type: '"date" | "hourAndMinute" | "dateAndTime"', default: '"dateAndTime"', description: "What it picks." },
          { name: "datePickerStyle", type: '"automatic" | "compact" | "graphical" | "wheel"', default: '"automatic"', description: "automatic is compact. graphical with hourAndMinute draws compact." },
          { name: "in", type: "{ min?: Date; max?: Date }", description: "The range; days and rows outside it read gray." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "labelsHidden", type: "boolean", default: "false", description: "The label isn't drawn." },
          { name: "locale", type: "string", default: "the browser's", description: "BCP 47: names, column order, first weekday, 12 or 24 hours." },
          { name: "now", type: "Date", default: "today", description: "The calendar's highlighted day." },
          { name: "tint", type: "string", description: "The accent: today, the open pill, the calendar's chevrons." },
          { name: "firstLayout", type: "boolean", default: "false", description: "Only for comparing with an iOS capture: the graphical row as iOS first lays it out." },
          { name: "className, style", type: "string, CSSProperties", description: "On the row." },
        ]}
      />
      <PropsTable
        title="ColorPicker"
        rows={[
          { name: "children", type: "ReactNode", description: "The row's label; a string names the well." },
          { name: "selection", type: "string", description: '"#RRGGBB", "#RRGGBBAA" or "color(display-p3 r g b / a)".' },
          { name: "defaultSelection", type: "string", default: '"#0088FF"', description: "Initial colour when uncontrolled." },
          { name: "onChange", type: "(color: string) => void", description: '"#RRGGBB" ("#RRGGBBAA" when not opaque), or color(display-p3 ...) past sRGB.' },
          { name: "supportsOpacity", type: "boolean", default: "true", description: "Shows the opacity track." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "labelsHidden", type: "boolean", default: "false", description: "The label isn't drawn." },
          { name: "className, style", type: "string, CSSProperties", description: "On the row." },
        ]}
      />

      <h2>Building blocks</h2>
      <p>
        The pickers are made of three exported pieces, for a screen of your own: <code>Calendar</code> (the month grid with its paging, title wheels and
        keyboard), <code>TimeWheel</code> (hours, minutes and AM/PM in the locale&apos;s clock) and <code>Wheel</code> (any columns on a cylinder). Each is
        controlled.
      </p>
      <PropsTable
        title="Calendar"
        rows={[
          { name: "selection", type: "Date", description: "Required. The selected day." },
          { name: "onChange", type: "(date: Date) => void", description: "Required. A day picked." },
          { name: "today", type: "Date", description: "Required. The highlighted day." },
          { name: "locale", type: "string", description: "Required. BCP 47." },
          { name: "layout", type: '"inline" | "popup" | "regular" | "duo"', default: '"inline"', description: "A phone's row, the compact pop-up, an iPad's row, the Duo's outer panel." },
          { name: "min, max", type: "Date", description: "The range." },
          { name: "tint", type: "string", description: "The accent." },
          { name: "wheelBox", type: "{ x: number; y: number; width: number }", description: "Where the month and year wheels sit." },
          { name: "footer", type: "ReactNode", description: "Under the grid." },
          { name: "style", type: "CSSProperties", description: "On the root." },
        ]}
      />
      <PropsTable
        title="TimeWheel"
        rows={[
          { name: "value", type: "Date", description: "Required." },
          { name: "onChange", type: "(date: Date) => void", description: "Required. A column came to rest." },
          { name: "locale", type: "string", description: "Required. 12 or 24 hours, column order." },
          { name: "width", type: "number", description: "Required." },
          { name: "height, center", type: "number", default: "216, 107.833", description: "The wheel's height and where its axis is." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
        ]}
      />
      <PropsTable
        title="Wheel"
        rows={[
          { name: "columns", type: "WheelColumn[]", description: "Required. Each column's id, position, width, alignment, row range, text and spoken value." },
          { name: "values", type: "Record<string, number>", description: "Required. Each column's row." },
          { name: "onChange", type: "(id: string, index: number, from: number) => void", description: "Required. A column came to rest on a row." },
          { name: "onCommit", type: "() => void", description: "While moving, what's under the band changed." },
          { name: "width", type: "number", description: "Required." },
          { name: "height, center", type: "number", default: "216, 107.833", description: "The wheel's height and where its axis is." },
          { name: "row", type: "number", default: "32", description: "Row pitch: 32 in a date picker, 30 in a Picker." },
          { name: "bandInset", type: "number", default: "9", description: "The band's inset from the sides: none under a calendar's title." },
          { name: "fontSize", type: "number", description: "One size for every row; a date picker's are 21 and 23.5 by default." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding." },
          { name: "aria-label, style", type: "string, CSSProperties", description: 'On the role="group" root.' },
        ]}
      />

      <h2>Keyboard and accessibility</h2>
      <ul>
        <li>A wheel column is a <code>spinbutton</code>: ArrowUp and ArrowDown step, PageUp and PageDown step five, Home and End go to the ends.</li>
        <li>
          The calendar&apos;s days are a <code>grid</code> of <code>gridcell</code> buttons: arrows move a day or a week, Home and End go to the week&apos;s ends,
          PageUp and PageDown a month, Enter and Space pick.
        </li>
        <li>
          A compact pill and the colour well have <code>aria-haspopup=&quot;dialog&quot;</code> and <code>aria-expanded</code>; a tap outside or Escape closes the
          pop-up and focus goes back.
        </li>
      </ul>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Picker(title, selection:) { }", '<Picker title options selection onChange>'],
          [".pickerStyle(.segmented / .menu / .navigationLink / .wheel)", 'pickerStyle="segmented" / "menu" / "navigationLink" / "wheel"'],
          [".navigationDestination for a navigation-link Picker", "destination={(v) => pickerDestination(v) ?? ...}"],
          ["DatePicker(title, selection:, in:, displayedComponents:)", "<DatePicker selection onChange in displayedComponents>title</DatePicker>"],
          [".datePickerStyle(.compact / .graphical / .wheel)", 'datePickerStyle="compact" / "graphical" / "wheel"'],
          ["displayedComponents: [.date, .hourAndMinute]", 'displayedComponents="dateAndTime" (or "date", "hourAndMinute")'],
          [".environment(\\.locale, Locale(identifier:))", "locale"],
          ["ColorPicker(title, selection:, supportsOpacity:)", "<ColorPicker selection onChange supportsOpacity>title</ColorPicker>"],
          [".labelsHidden()", "labelsHidden"],
        ]}
      />
    </article>
  );
}

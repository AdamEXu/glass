"use client";

import { SegmentedPicker } from "@adamexu/glass";
import { LayoutGrid, List, Rows3 } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Basic() {
  const [range, setRange] = useState("week");
  return (
    <Example
      code={`const [range, setRange] = useState("week");

<SegmentedPicker
  aria-label="Range"
  selection={range}
  onChange={setRange}
  segments={[
    { value: "day", label: "Day" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
  ]}
/>`}
    >
      <div className="doc-stack">
        <SegmentedPicker
          aria-label="Range"
          selection={range}
          onChange={setRange}
          segments={[
            { value: "day", label: "Day" },
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
            { value: "year", label: "Year" },
          ]}
        />
        <span className="doc-readout">selection = &quot;{range}&quot;</span>
      </div>
    </Example>
  );
}

export default function SegmentedPickerDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="SegmentedPicker"
        summary="SwiftUI's segmented Picker. Press the selection and it lifts into a glass droplet you can drag anywhere, even off the control; it takes the nearest segment on release. Press another segment and it is chosen on release."
        importLine={`import { SegmentedPicker } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>It fills the width it is offered and splits it evenly.</p>
      <Basic />

      <h2>Icons, fixed size and control size</h2>
      <p>
        A segment can be an icon (give it an <code>aria-label</code>). <code>fixed</code> is <code>.fixedSize()</code>: as wide as the labels need. Control sizes mini
        to regular are 32 px tall, large and extraLarge 49; the font stays the same.
      </p>
      <Example
        code={`const icon = (Icon) => <Icon size={17} className="glass-segmented__icon" />;

<SegmentedPicker
  aria-label="View"
  fixed
  defaultSelection="grid"
  segments={[
    { value: "grid", icon: icon(LayoutGrid), "aria-label": "Grid" },
    { value: "list", icon: icon(List), "aria-label": "List" },
    { value: "rows", icon: icon(Rows3), "aria-label": "Rows" },
  ]}
/>
<SegmentedPicker
  aria-label="Size"
  controlSize="large"
  fixed
  defaultSelection="m"
  segments={[
    { value: "s", label: "Small" },
    { value: "m", label: "Medium" },
    { value: "l", label: "Large", disabled: true },
  ]}
/>`}
      >
        <div className="example__row">
          <SegmentedPicker
            aria-label="View"
            fixed
            defaultSelection="grid"
            segments={[
              { value: "grid", icon: <LayoutGrid size={17} className="glass-segmented__icon" />, "aria-label": "Grid" },
              { value: "list", icon: <List size={17} className="glass-segmented__icon" />, "aria-label": "List" },
              { value: "rows", icon: <Rows3 size={17} className="glass-segmented__icon" />, "aria-label": "Rows" },
            ]}
          />
          <SegmentedPicker
            aria-label="Size"
            controlSize="large"
            fixed
            defaultSelection="m"
            segments={[
              { value: "s", label: "Small" },
              { value: "m", label: "Medium" },
              { value: "l", label: "Large", disabled: true },
            ]}
          />
        </div>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "segments", type: "Segment<T>[]", description: "The options, in order. See below." },
          { name: "selection", type: "T", description: "SwiftUI selection: controlled. Leave it out and the picker keeps its own." },
          { name: "defaultSelection", type: "T", description: "The initial selection when uncontrolled." },
          { name: "onChange", type: "(value: T) => void", description: "After the lift that changes it, never during a drag." },
          { name: "controlSize", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', default: '"regular"', description: "mini to regular are 32 px tall, large and extraLarge 49." },
          { name: "fixed", type: "boolean", default: "false", description: "SwiftUI .fixedSize(): as wide as the labels need instead of the width offered." },
          { name: "disabled", type: "boolean", default: "false", description: "SwiftUI .disabled(_:): the whole control at half opacity." },
          { name: "tint", type: "string", description: "Accepted and ignored, as on iOS 27.2, where .tint leaves the segmented picker as it is." },
          { name: "id, aria-label", type: "string", description: 'On the role="radiogroup" element.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />
      <PropsTable
        title="Segment<T>"
        rows={[
          { name: "value", type: "T", description: "SwiftUI's .tag." },
          { name: "label", type: "string", description: "The title. With an icon too, the title is drawn alone, as iOS draws a Label in a segment." },
          { name: "icon", type: "ReactNode", description: "An icon, 17 px." },
          { name: "disabled", type: "boolean", description: "This segment can't be chosen (UIKit's setEnabled(_:forSegmentAt:))." },
          { name: "aria-label", type: "string", description: "Its accessible name, for an icon." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The picker is a <code>role=&quot;radiogroup&quot;</code>: the arrow keys move the selection, Home and End jump to the ends. Pressing an unselected segment dims
        its label, and sliding off cancels. It is drawn for Chromium, where the lifted droplet refracts the labels and whatever is behind it.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Picker(selection:).pickerStyle(.segmented)", "<SegmentedPicker segments selection onChange>"],
          ["Text(\"Day\").tag(\"day\")", '{ value: "day", label: "Day" }'],
          [".controlSize(.large)", 'controlSize="large"'],
          [".fixedSize()", "fixed"],
          [".disabled(true)", "disabled"],
        ]}
      />
    </article>
  );
}

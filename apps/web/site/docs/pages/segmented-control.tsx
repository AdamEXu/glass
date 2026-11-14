"use client";

import { SegmentedControl } from "@adamexu/glass";
import { LayoutGrid, List } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Basic() {
  const [range, setRange] = useState("week");
  return (
    <Example
      code={`const [range, setRange] = useState("week");

<SegmentedControl
  aria-label="Range"
  value={range}
  onValueChange={setRange}
  items={[
    { value: "day", label: "Day" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
  ]}
/>`}
    >
      <div className="doc-stack">
        <SegmentedControl
          aria-label="Range"
          value={range}
          onValueChange={setRange}
          items={[
            { value: "day", label: "Day" },
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
            { value: "year", label: "Year" },
          ]}
        />
        <span className="doc-readout">value = &quot;{range}&quot;</span>
      </div>
    </Example>
  );
}

export default function SegmentedControlDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="SegmentedControl"
        summary="A row of mutually exclusive options. Press and drag across it and a glass thumb follows the finger; the value changes when it lifts."
        importLine={`import { SegmentedControl } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>It fills the width it is offered and splits it evenly.</p>
      <Basic />

      <h2>Icons, hug and size</h2>
      <p>
        An item can be an icon (give it an <code>aria-label</code>). <code>hug</code> makes the control as wide as its labels need. Sizes mini to regular are 32 px
        tall, large and extraLarge 49; the font stays the same.
      </p>
      <Example
        code={`<SegmentedControl
  aria-label="View"
  hug
  defaultValue="grid"
  items={[
    { value: "grid", icon: <LayoutGrid />, "aria-label": "Grid" },
    { value: "list", icon: <List />, "aria-label": "List" },
  ]}
/>
<SegmentedControl
  aria-label="Size"
  size="large"
  hug
  defaultValue="m"
  items={[
    { value: "s", label: "Small" },
    { value: "m", label: "Medium" },
    { value: "l", label: "Large", disabled: true },
  ]}
/>`}
      >
        <div className="example__row">
          <SegmentedControl
            aria-label="View"
            hug
            defaultValue="grid"
            items={[
              { value: "grid", icon: <LayoutGrid size={17} strokeWidth={2.25} />, "aria-label": "Grid" },
              { value: "list", icon: <List size={17} strokeWidth={2.25} />, "aria-label": "List" },
            ]}
          />
          <SegmentedControl
            aria-label="Size"
            size="large"
            hug
            defaultValue="m"
            items={[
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
          { name: "items", type: "SegmentedItem<T>[]", description: "The options, in order. See below." },
          { name: "value", type: "T extends string", description: "Controlled selection." },
          { name: "defaultValue", type: "T", description: "Initial selection when uncontrolled." },
          { name: "onValueChange", type: "(value: T) => void", description: "After the lift that changes it, never mid-drag." },
          { name: "size", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', description: "mini to regular are 32 px tall, large and extraLarge 49." },
          { name: "hug", type: "boolean", default: "false", description: "As wide as the labels need instead of the space offered." },
          { name: "disabled", type: "boolean", default: "false", description: "The whole control stops responding and dims." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
          { name: "id, aria-*", type: "string", description: 'On the role="radiogroup" element.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />
      <PropsTable
        title="SegmentedItem<T>"
        rows={[
          { name: "value", type: "T", description: "The item's value." },
          { name: "label", type: "string", description: "Its text." },
          { name: "icon", type: "ReactNode", description: "An icon, alone or before the label." },
          { name: "disabled", type: "boolean", description: "This item can't be chosen." },
          { name: "aria-label", type: "string", description: "Its accessible name, for an icon-only item." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The control is a <code>role=&quot;radiogroup&quot;</code>. Under reduced motion it selects on the lift with no slide. Outside Chromium the lifted thumb is
        frosted, or stays solid under reduced transparency or <code>fallback=&quot;none&quot;</code>.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Picker(...).pickerStyle(.segmented)", "<SegmentedControl items value onValueChange>"],
          [".controlSize(.large)", 'size="large"'],
        ]}
      />
    </article>
  );
}

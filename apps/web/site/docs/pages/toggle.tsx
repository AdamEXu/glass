"use client";

import { Toggle } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Controlled() {
  const [wifi, setWifi] = useState(true);
  return (
    <Example
      code={`const [wifi, setWifi] = useState(true);

<Toggle isOn={wifi} onChange={setWifi}>Wi-Fi</Toggle>
<Toggle defaultOn tint="#ff5a1f">Tinted</Toggle>
<Toggle disabled>Disabled</Toggle>`}
    >
      <div className="doc-stack">
        <Toggle isOn={wifi} onChange={setWifi}>
          Wi-Fi
        </Toggle>
        <Toggle defaultOn tint="#ff5a1f">
          Tinted
        </Toggle>
        <Toggle disabled>Disabled</Toggle>
        <span className="doc-readout">isOn = {String(wifi)}</span>
      </div>
    </Example>
  );
}

export default function ToggleDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Toggle"
        summary="SwiftUI's Toggle, the iOS switch. Under a finger its thumb lifts into a glass droplet that can be dragged across or off the switch; the value changes when the finger lifts. Switch is the same component under its UIKit name."
        importLine={`import { Toggle } from "@adamexu/glass"; // or { Switch }`}
      />

      <h2>Basic</h2>
      <p>With no label, name it with aria-label.</p>
      <Example
        code={`<Toggle defaultOn aria-label="Wi-Fi" />
<Toggle aria-label="Bluetooth" />`}
      >
        <div className="example__row">
          <Toggle defaultOn aria-label="Wi-Fi" />
          <Toggle aria-label="Bluetooth" />
        </div>
      </Example>

      <h2>Label, tint and state</h2>
      <p>
        Children are the label, drawn at the leading edge with the switch at the trailing one, as in a List row. <code>labelsHidden</code> keeps the label for
        screen readers only.
      </p>
      <Controlled />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "isOn", type: "boolean", description: "SwiftUI isOn: a controlled value. Leave it out and the toggle keeps its own." },
          { name: "defaultOn", type: "boolean", default: "false", description: "The initial value when uncontrolled." },
          { name: "onChange", type: "(isOn: boolean) => void", description: "Runs when the finger lifts, never during a drag." },
          { name: "tint", type: "string", description: "SwiftUI .tint(_:): any CSS colour, for the on state." },
          { name: "disabled", type: "boolean", default: "false", description: "SwiftUI .disabled(_:): stops responding and dims." },
          { name: "children", type: "ReactNode", description: "The label, at the leading edge." },
          { name: "labelsHidden", type: "boolean", default: "false", description: "SwiftUI .labelsHidden(): the label is only spoken." },
          { name: "idiom", type: '"phone" | "pad" | "duo"', default: '"phone"', description: "The device whose feel to match. The look is the same; on iPad a drag has a gate before the thumb moves." },
          { name: "id, aria-label", type: "string", description: 'Go on the role="switch" button.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The toggle is a <code>role=&quot;switch&quot;</code> button, so Space and Enter flip it. It is drawn for Chromium, where the lifted thumb refracts the track
        and whatever is behind it.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Toggle(isOn:)", "<Toggle isOn onChange>"],
          ['Toggle("Wi-Fi", isOn:)', "<Toggle isOn onChange>Wi-Fi</Toggle>"],
          [".tint(.orange)", 'tint="orange"'],
          [".labelsHidden()", "labelsHidden"],
          [".disabled(true)", "disabled"],
        ]}
      />
    </article>
  );
}

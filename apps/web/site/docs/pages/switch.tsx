"use client";

import { Switch } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Controlled() {
  const [on, setOn] = useState(true);
  return (
    <Example
      code={`const [on, setOn] = useState(true);

<Switch checked={on} onCheckedChange={setOn}>Notifications</Switch>
<Switch defaultChecked tint="#ff5a1f">Tinted</Switch>
<Switch disabled>Disabled</Switch>`}
    >
      <div className="doc-stack">
        <Switch checked={on} onCheckedChange={setOn}>
          Notifications
        </Switch>
        <Switch defaultChecked tint="#ff5a1f">
          Tinted
        </Switch>
        <Switch disabled>Disabled</Switch>
        <span className="doc-readout">checked = {String(on)}</span>
      </div>
    </Example>
  );
}

export default function SwitchDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Switch"
        summary="The iOS toggle. Under a finger its thumb lifts into a glass lens and can be dragged across; it flips when the finger lifts."
        importLine={`import { Switch } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>With no label, name it with aria-label or aria-labelledby.</p>
      <Example code={`<Switch defaultChecked aria-label="Wi-Fi" />
<Switch aria-label="Bluetooth" />`}>
        <div className="example__row">
          <Switch defaultChecked aria-label="Wi-Fi" />
          <Switch aria-label="Bluetooth" />
        </div>
      </Example>

      <h2>Label, tint and state</h2>
      <p>Children are drawn before the switch and label it; the two spread across the row, as in a List.</p>
      <Controlled />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "checked", type: "boolean", description: "Controlled state." },
          { name: "defaultChecked", type: "boolean", default: "false", description: "Initial state when uncontrolled." },
          { name: "onCheckedChange", type: "(checked: boolean) => void", description: "Runs when the finger lifts, never during a drag." },
          { name: "tint", type: "string", description: "The track colour when on." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding and dims." },
          { name: "name", type: "string", description: 'Submits "on" in a form when checked.' },
          { name: "children", type: "ReactNode", description: "An optional label, drawn before the switch, spread across the row." },
          { name: "id, aria-*", type: "string", description: 'Go on the role="switch" button.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The switch is a <code>role=&quot;switch&quot;</code> button, so Space and Enter toggle it. Under reduced motion it flips on the lift with no travel. Outside
        Chromium the lifted thumb is frosted, or stays solid under reduced transparency or <code>fallback=&quot;none&quot;</code>.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Toggle(isOn:)", "<Switch checked onCheckedChange>"],
          ['Toggle("Wi-Fi", isOn:)', "<Switch>Wi-Fi</Switch>"],
        ]}
      />
    </article>
  );
}

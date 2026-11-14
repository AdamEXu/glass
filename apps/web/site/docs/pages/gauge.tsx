"use client";

import { Button, Gauge } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Animated() {
  const [level, setLevel] = useState(0.3);
  return (
    <Example
      code={`const [level, setLevel] = useState(0.3);

<Gauge value={level} animated label="Battery" currentValueLabel={\`\${Math.round(level * 100)}%\`} />
<Gauge value={level} animated variant="accessoryCircularCapacity" label={Math.round(level * 100)} aria-label="Battery" />
<Button onClick={() => setLevel(Math.round(Math.random() * 100) / 100)}>New value</Button>`}
    >
      <div className="doc-stack">
        <Gauge value={level} animated label="Battery" currentValueLabel={`${Math.round(level * 100)}%`} />
      </div>
      <Gauge value={level} animated variant="accessoryCircularCapacity" label={Math.round(level * 100)} aria-label="Battery" />
      <Button onClick={() => setLevel(Math.round(Math.random() * 100) / 100)}>New value</Button>
    </Example>
  );
}

export default function GaugeDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Gauge"
        summary="A value within a range, drawn as a bar or a ring in any of the SwiftUI gauge styles. Flat, as on iOS: no glass."
        importLine={`import { Gauge } from "@adamexu/glass";`}
      />

      <h2>Bars and rings</h2>
      <p>
        <code>automatic</code> is <code>linearCapacity</code>. The accessory styles are the compact ones from widgets. A <code>tint</code> array is a gradient across the
        whole bar or ring, whatever the value.
      </p>
      <Example
        code={`<Gauge value={0.62} label="Storage" minimumValueLabel="0" maximumValueLabel="128 GB" />
<Gauge value={0.4} variant="accessoryLinear" tint={["#18b56b", "#ffcf33", "#ff5a1f"]} aria-label="Load" />
<Gauge value={0.75} variant="accessoryLinearCapacity" label="Steps" aria-label="Steps" />
<Gauge value={21} min={10} max={30} variant="accessoryCircular" label="°C" currentValueLabel={21} />
<Gauge value={0.8} variant="accessoryCircularCapacity" label="80" tint="#2b55ff" aria-label="Done" />`}
      >
        <div className="doc-stack">
          <Gauge value={0.62} label="Storage" minimumValueLabel="0" maximumValueLabel="128 GB" />
          <Gauge value={0.4} variant="accessoryLinear" tint={["#18b56b", "#ffcf33", "#ff5a1f"]} aria-label="Load" />
          <Gauge value={0.75} variant="accessoryLinearCapacity" label="Steps" aria-label="Steps" />
        </div>
        <div className="example__row">
          <Gauge value={21} min={10} max={30} variant="accessoryCircular" label="°C" currentValueLabel={21} />
          <Gauge value={0.8} variant="accessoryCircularCapacity" label="80" tint="#2b55ff" aria-label="Done" />
        </div>
      </Example>

      <h2>Animated</h2>
      <p>
        With <code>animated</code>, value changes ease on a critically damped spring (a step under reduced motion). Without it they step.
      </p>
      <Animated />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "Required. Clamped to min..max." },
          { name: "min", type: "number", default: "0", description: "The low end." },
          { name: "max", type: "number", default: "1", description: "The high end." },
          {
            name: "variant",
            type: '"automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity"',
            default: '"automatic"',
            description: "automatic is linearCapacity.",
          },
          { name: "label", type: "ReactNode", description: "Centered over the bar, or in the ring's opening; only spoken where a variant doesn't draw it." },
          { name: "currentValueLabel", type: "ReactNode", description: "The value as text." },
          { name: "minimumValueLabel", type: "ReactNode", description: "The low end's label." },
          { name: "maximumValueLabel", type: "ReactNode", description: "The high end's label." },
          { name: "tint", type: "string | string[]", description: "A colour, or a gradient's colours across the whole bar." },
          { name: "animated", type: "boolean", default: "false", description: "Value changes ease on a critically damped spring (a step under reduced motion)." },
          { name: "id, aria-*", type: "string", description: 'On the role="meter" element.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Gauge(value:, in:) { } currentValueLabel: { }", "<Gauge value min max label currentValueLabel>"],
          [".gaugeStyle(.accessoryCircular)", 'variant="accessoryCircular"'],
          ["withAnimation { value = x } on a Gauge", "animated"],
        ]}
      />
    </article>
  );
}

"use client";

import { Slider } from "@adamexu/glass";
import { Sun, SunDim } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Basic() {
  const [value, setValue] = useState(0.6);
  const [committed, setCommitted] = useState(0.6);
  return (
    <Example
      code={`const [value, setValue] = useState(0.6);
const [committed, setCommitted] = useState(0.6);

<Slider
  aria-label="Brightness"
  value={value}
  onValueChange={setValue}
  onValueCommit={setCommitted}
  minLabel={<SunDim />}
  maxLabel={<Sun />}
/>`}
    >
      <div className="doc-stack">
        <Slider
          aria-label="Brightness"
          value={value}
          onValueChange={setValue}
          onValueCommit={setCommitted}
          minLabel={<SunDim size={18} />}
          maxLabel={<Sun size={18} />}
        />
        <span className="doc-readout">
          value = {value.toFixed(2)}, committed = {committed.toFixed(2)}
        </span>
      </div>
    </Example>
  );
}

function Ranged() {
  const [balance, setBalance] = useState(0);
  return (
    <Example
      code={`const [balance, setBalance] = useState(0);

<Slider aria-label="Size" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} tint="#ff5a1f" />
<Slider aria-label="Rating" min={1} max={5} step={1} defaultValue={3} />
<Slider aria-label="Balance" min={-1} max={1} neutralValue={0} value={balance} onValueChange={setBalance} />`}
    >
      <div className="doc-stack">
        <Slider aria-label="Size" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} tint="#ff5a1f" />
        <Slider aria-label="Rating" min={1} max={5} step={1} defaultValue={3} />
        <Slider aria-label="Balance" min={-1} max={1} neutralValue={0} value={balance} onValueChange={setBalance} />
        <span className="doc-readout">balance = {balance.toFixed(2)}</span>
      </div>
    </Example>
  );
}

export default function SliderDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Slider"
        summary="A continuous or stepped value. The thumb lifts into a glass lens under the finger, a flick throws it, and dragging past either end rubber-bands the track."
        importLine={`import { Slider } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>
        <code>onValueChange</code> hears every change while dragging. <code>onValueCommit</code> runs once per gesture, after the finger lifts and a throw has come to
        rest, and on each keyboard step.
      </p>
      <Basic />

      <h2>Ticks, steps and a neutral value</h2>
      <p>
        Ticks are marks the thumb snaps to. <code>step</code> rounds the value. <code>neutralValue</code> is where the fill starts, so it can grow either way.
      </p>
      <Ranged />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "Controlled value." },
          { name: "defaultValue", type: "number", description: "Initial value when uncontrolled." },
          { name: "onValueChange", type: "(value: number) => void", description: "Every change while dragging." },
          { name: "onValueCommit", type: "(value: number) => void", description: "Once per gesture: after the finger lifts and a throw has come to rest; each keyboard step." },
          { name: "min", type: "number", default: "0", description: "The low end." },
          { name: "max", type: "number", default: "1", description: "The high end." },
          { name: "step", type: "number", description: "Rounds the value to this increment." },
          { name: "ticks", type: "number[]", description: "Marks at these values, which the thumb snaps to." },
          { name: "neutralValue", type: "number", description: "The fill starts here." },
          { name: "tint", type: "string", description: "The fill colour." },
          { name: "thumbHidden", type: "boolean", default: "false", description: "Draws no thumb." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding and dims." },
          { name: "minLabel", type: "ReactNode", description: "Drawn before the track (an icon of the low end). Decorative." },
          { name: "maxLabel", type: "ReactNode", description: "Drawn after the track." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
          { name: "id, aria-*", type: "string", description: 'Go on the role="slider" element: aria-label, aria-valuetext.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The slider is a <code>role=&quot;slider&quot;</code> element: the arrow keys step it (by <code>step</code>, or a hundredth of the range), Page Up and Page Down move a tenth, Home and End jump to the ends. Under reduced motion the thumb follows the finger without lifting.
        Outside Chromium the lifted thumb is frosted, or stays solid under reduced transparency or <code>fallback=&quot;none&quot;</code>.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Slider(value:in:step:)", "<Slider value min max step>"],
          ["Slider(...) minimumValueLabel: maximumValueLabel:", "<Slider minLabel maxLabel>"],
        ]}
      />
    </article>
  );
}

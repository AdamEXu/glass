"use client";

import { Slider } from "@adamexu/glass";
import { Sun, SunDim } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Basic() {
  const [value, setValue] = useState(0.6);
  const [editing, setEditing] = useState(false);
  return (
    <Example
      code={`const [value, setValue] = useState(0.6);
const [editing, setEditing] = useState(false);

<Slider
  aria-label="Brightness"
  value={value}
  onChange={setValue}
  onEditingChanged={setEditing}
  minimumValueLabel={<SunDim size={22} className="glass-slider__icon" />}
  maximumValueLabel={<Sun size={22} className="glass-slider__icon" />}
/>`}
    >
      <div className="doc-stack">
        <Slider
          aria-label="Brightness"
          value={value}
          onChange={setValue}
          onEditingChanged={setEditing}
          minimumValueLabel={<SunDim size={22} className="glass-slider__icon" />}
          maximumValueLabel={<Sun size={22} className="glass-slider__icon" />}
        />
        <span className="doc-readout">
          value = {value.toFixed(2)}
          {editing ? " (editing)" : ""}
        </span>
      </div>
    </Example>
  );
}

function Ranged() {
  const [rating, setRating] = useState(3);
  return (
    <Example
      code={`const [rating, setRating] = useState(3);

<Slider aria-label="Size" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} tint="#ff5a1f" />
<Slider aria-label="Rating" in={[1, 5]} step={1} value={rating} onChange={setRating} />
<Slider aria-label="Balance" defaultValue={0.7} neutralValue={0.5} />
<Slider aria-label="Progress" defaultValue={0.6} thumbHidden />`}
    >
      <div className="doc-stack">
        <Slider aria-label="Size" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} tint="#ff5a1f" />
        <Slider aria-label="Rating" in={[1, 5]} step={1} value={rating} onChange={setRating} />
        <Slider aria-label="Balance" defaultValue={0.7} neutralValue={0.5} />
        <Slider aria-label="Progress" defaultValue={0.6} thumbHidden />
        <span className="doc-readout">rating = {rating}</span>
      </div>
    </Example>
  );
}

export default function SliderDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Slider"
        summary="SwiftUI's Slider. Press the thumb and it lifts into a glass droplet; drag it, past the ends or off the track, and let go moving and it runs on. The track itself takes no touch."
        importLine={`import { Slider } from "@adamexu/glass";`}
      />

      <h2>Basic</h2>
      <p>
        <code>onChange</code> runs on every frame of a drag and of the run-on after it. <code>onEditingChanged</code> is SwiftUI&apos;s: true at the first change of
        a drag, false once the value has stopped.
      </p>
      <Basic />

      <h2>Ticks, steps and a neutral value</h2>
      <p>
        Ticks are marks the thumb snaps to. <code>step</code> rounds the value and puts a tick at every step, as on iOS. <code>neutralValue</code> is where the fill
        starts, so it can grow either way. <code>thumbHidden</code> draws the track alone.
      </p>
      <Ranged />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "SwiftUI value: controlled. Leave it out and the slider keeps its own." },
          { name: "defaultValue", type: "number", default: "the middle", description: "The initial value when uncontrolled." },
          { name: "onChange", type: "(value: number) => void", description: "Every frame of a drag and of the run-on after it." },
          { name: "onEditingChanged", type: "(editing: boolean) => void", description: "True at the first change of a drag (a press alone reports nothing), false when the value has stopped." },
          { name: "in", type: "[number, number]", default: "[0, 1]", description: "SwiftUI in: the range." },
          { name: "step", type: "number", description: "SwiftUI step: rounds the value, with a tick at every step." },
          { name: "ticks", type: "number[]", description: "SwiftUI ticks: marks at these values, which the thumb snaps to." },
          { name: "neutralValue", type: "number", description: "SwiftUI neutralValue: the fill runs from here to the thumb." },
          { name: "enabledBounds", type: "[number, number]", description: "SwiftUI enabledBounds. Only the upper bound stops a drag, as on iOS 27.2." },
          { name: "minimumValueLabel", type: "ReactNode", description: "Drawn before the track." },
          { name: "maximumValueLabel", type: "ReactNode", description: "Drawn after the track." },
          { name: "label", type: "string", description: "SwiftUI label: only spoken, the accessible name when there is no aria-label." },
          { name: "currentValueLabel", type: "string", description: "Spoken as the value's text (aria-valuetext)." },
          { name: "tint", type: "string", description: "SwiftUI .tint(_:): the fill colour." },
          { name: "thumbHidden", type: "boolean", default: "false", description: "SwiftUI .sliderThumbVisibility(.hidden)." },
          { name: "disabled", type: "boolean", default: "false", description: "SwiftUI .disabled(_:)." },
          { name: "animated", type: "boolean", default: "false", description: "withAnimation: a new value from outside springs there instead of jumping." },
          { name: "idiom", type: '"phone" | "pad" | "duo"', default: '"phone"', description: "The device whose feel to match. The look is the same; on iPad a drag holds a moment longer." },
          { name: "id, aria-label", type: "string", description: 'Go on the role="slider" element.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        The slider is a <code>role=&quot;slider&quot;</code> element: the arrow keys step it (by <code>step</code>, or a hundredth of the range), Page Up and Page Down
        move a tenth, Home and End jump to the ends. It is drawn for Chromium, where the lifted thumb refracts the track and whatever is behind it.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Slider(value:in:step:)", "<Slider value onChange in step>"],
          ["Slider(...) minimumValueLabel: maximumValueLabel:", "<Slider minimumValueLabel maximumValueLabel>"],
          ["Slider(..., onEditingChanged:)", "onEditingChanged"],
          ["Slider(..., neutralValue:)", "neutralValue"],
          ["Slider(...) ticks:", "ticks"],
          [".sliderThumbVisibility(.hidden)", "thumbHidden"],
          [".tint(.orange)", 'tint="orange"'],
        ]}
      />
    </article>
  );
}

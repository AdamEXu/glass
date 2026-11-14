"use client";

import { Button, ProgressView, Stepper } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function Bar() {
  const [done, setDone] = useState(4);
  return (
    <Example
      code={`const [done, setDone] = useState(4);

<ProgressView value={done} max={10} label="Uploading" currentValueLabel={\`\${done} of 10 files\`} />
<ProgressView value={0.7} tint="#18b56b" aria-label="Storage" />
<ProgressView variant="linear" aria-label="Waiting" />`}
    >
      <div className="doc-stack">
        <ProgressView value={done} max={10} label="Uploading" currentValueLabel={`${done} of 10 files`} />
        <ProgressView value={0.7} tint="#18b56b" aria-label="Storage" />
        <ProgressView variant="linear" aria-label="Waiting" />
        <Stepper label="Files done" labelHidden value={done} onValueChange={setDone} min={0} max={10} />
      </div>
    </Example>
  );
}

function Spinners() {
  const [loading, setLoading] = useState(false);
  return (
    <Example
      code={`const [loading, setLoading] = useState(false);

<Button onClick={() => setLoading(!loading)}>{loading ? "Stop" : "Start"}</Button>
{loading && (
  <>
    <ProgressView size="small" />
    <ProgressView />
    <ProgressView size="large" label="Loading" />
  </>
)}`}
    >
      <Button onClick={() => setLoading(!loading)}>{loading ? "Stop" : "Start"}</Button>
      <div className="example__row" style={{ minHeight: 64 }}>
        {loading && (
          <>
            <ProgressView size="small" />
            <ProgressView />
            <ProgressView size="large" label="Loading" />
          </>
        )}
      </div>
    </Example>
  );
}

export default function ProgressViewDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="ProgressView"
        summary="A bar when there is a value, a spinner when there isn't. Flat, as on iOS: no glass, so it looks the same in every browser."
        importLine={`import { ProgressView } from "@adamexu/glass";`}
      />

      <h2>Bar</h2>
      <p>
        With a value it is a bar: <code>label</code> goes over it, <code>currentValueLabel</code> under it. A bar's value changes in a step, never animated.{" "}
        <code>variant=&quot;linear&quot;</code> without a value is an empty, still track.
      </p>
      <Bar />

      <h2>Spinner</h2>
      <p>
        Without a value it spins. Spinners are 14 px (mini, small), 20 (regular) or 37 (large, extraLarge), with the label centered under them. The spinner is 16
        frames stepped on the compositor, so it keeps time while the main thread is busy.
      </p>
      <Spinners />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number | null", description: "null or left out: indeterminate." },
          { name: "max", type: "number", default: "1", description: "The value that fills the bar." },
          {
            name: "variant",
            type: '"automatic" | "circular" | "linear"',
            default: '"automatic"',
            description: "automatic: a bar with a value, a spinner without. circular always spins; linear without a value is an empty, still track.",
          },
          { name: "size", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', default: '"regular"', description: "Spinners: 14 px (mini, small), 20, 37 (large, extraLarge)." },
          { name: "tint", type: "string", description: "A bar's fill, a spinner's blades." },
          { name: "label", type: "ReactNode", description: "Under a spinner (centered, secondary), over a bar." },
          { name: "currentValueLabel", type: "ReactNode", description: "Under a bar." },
          { name: "id, aria-*", type: "string", description: 'On the role="progressbar" element.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />

      <h2>Accessibility</h2>
      <p>
        It is a <code>role=&quot;progressbar&quot;</code>. With a value it has <code>aria-valuenow</code>, <code>aria-valuemin</code> 0 and{" "}
        <code>aria-valuemax</code>; without one it is <code>aria-busy</code>, and a spinner is named &quot;Loading&quot; unless labelled. The spinner keeps turning
        under reduced motion, since the turning is what says the work is going on.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["ProgressView() / ProgressView(value:, total:)", "<ProgressView /> / <ProgressView value max>"],
          [".progressViewStyle(.circular / .linear)", 'variant="circular" / "linear"'],
        ]}
      />
    </article>
  );
}

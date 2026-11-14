"use client";

import { Button, List, NavigationPage, NavigationStack, ProgressView, Section, Text } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

function Bar() {
  const [progress, setProgress] = useState(0.4);
  return (
    <Example
      backdrop="plain"
      code={`const [progress, setProgress] = useState(0.4);

<ProgressView value={progress} currentValueLabel={\`\${Math.round(progress * 100)}%\`}>
  Downloading
</ProgressView>
<ProgressView value={7} total={10} tint="#34C759" aria-label="Storage" />
<ProgressView progressViewStyle="linear" aria-label="Waiting" />
<Button buttonStyle="plain" onClick={() => setProgress((p) => (p > 0.5 ? 0.2 : 0.8))}>
  Change the bar
</Button>`}
    >
      <div className="doc-alone">
        <ProgressView value={progress} currentValueLabel={`${Math.round(progress * 100)}%`}>
          Downloading
        </ProgressView>
        <ProgressView value={7} total={10} tint="#34C759" aria-label="Storage" />
        <ProgressView progressViewStyle="linear" aria-label="Waiting" />
        <div>
          <Button buttonStyle="plain" onClick={() => setProgress((p) => (p > 0.5 ? 0.2 : 0.8))}>
            Change the bar
          </Button>
        </div>
      </div>
    </Example>
  );
}

function Spinners() {
  return (
    <Example
      backdrop="plain"
      code={`<ProgressView controlSize="small" />
<ProgressView />
<ProgressView controlSize="large" />
<ProgressView tint="#FF2D55">Loading</ProgressView>`}
    >
      <div className="example__row">
        <ProgressView controlSize="small" />
        <ProgressView />
        <ProgressView controlSize="large" />
        <ProgressView tint="#FF2D55">Loading</ProgressView>
      </div>
    </Example>
  );
}

function InList() {
  const [progress, setProgress] = useState(0.4);
  return (
    <Example
      backdrop="plain"
      code={`const [progress, setProgress] = useState(0.4);

<NavigationStack
  root={
    <NavigationPage title="Downloads">
      <List>
        <Section header="Progress">
          <ProgressView />
          <ProgressView>Loading</ProgressView>
          <ProgressView value={progress} />
          <ProgressView value={progress} currentValueLabel={\`\${Math.round(progress * 100)}%\`}>
            <Text>Downloading</Text>
          </ProgressView>
          <Button buttonStyle="plain" onClick={() => setProgress((p) => (p > 0.5 ? 0.2 : 0.8))}>
            Change the bar
          </Button>
        </Section>
      </List>
    </NavigationPage>
  }
/>`}
    >
      <Phone>
        <NavigationStack
          root={
            <NavigationPage title="Downloads">
              <List>
                <Section header="Progress">
                  <ProgressView />
                  <ProgressView>Loading</ProgressView>
                  <ProgressView value={progress} />
                  <ProgressView value={progress} currentValueLabel={`${Math.round(progress * 100)}%`}>
                    <Text>Downloading</Text>
                  </ProgressView>
                  <Button buttonStyle="plain" onClick={() => setProgress((p) => (p > 0.5 ? 0.2 : 0.8))}>
                    Change the bar
                  </Button>
                </Section>
              </List>
            </NavigationPage>
          }
        />
      </Phone>
    </Example>
  );
}

export default function ProgressViewDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="ProgressView"
        summary="A bar when there is a value, a spinner when there isn't. Flat, as on iOS: no glass."
        importLine={`import { ProgressView } from "@adamexu/glass";`}
      />

      <h2>Bar</h2>
      <p>
        With a value it is a bar, filled to <code>value / total</code>: the label (children) goes over it, <code>currentValueLabel</code> under it. A bar&apos;s value
        changes in a step, never animated, as SwiftUI&apos;s does even under <code>withAnimation</code>.{" "}
        <code>progressViewStyle=&quot;linear&quot;</code> without a value is an empty, still track.
      </p>
      <Bar />

      <h2>Spinner</h2>
      <p>
        Without a value it spins. Spinners are 14 px (<code>mini</code>, <code>small</code>), 20 (<code>regular</code>) or 37 (<code>large</code>,{" "}
        <code>extraLarge</code>), with the label centered under them. The spinner is 16 frames stepped on the compositor, so it keeps time while the main thread
        is busy.
      </p>
      <Spinners />

      <h2>In a List</h2>
      <p>Each one is its own row. While a presentation (an alert, a sheet, a pop-up) is up, a bar&apos;s fill goes gray, as UIKit dims its tints.</p>
      <InList />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number | null", description: "null or left out: indeterminate." },
          { name: "total", type: "number", default: "1", description: "The value that fills the bar." },
          {
            name: "progressViewStyle",
            type: '"automatic" | "circular" | "linear"',
            default: '"automatic"',
            description: "automatic: a bar with a value, a spinner without. circular always spins; linear without a value is an empty, still track.",
          },
          { name: "controlSize", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', default: '"regular"', description: "Spinners only: 14 px (mini, small), 20, 37 (large, extraLarge)." },
          { name: "tint", type: "string", description: "A bar's fill, a spinner's blades." },
          { name: "children", type: "ReactNode", description: "The label: under a spinner (centered, secondary), over a bar." },
          { name: "currentValueLabel", type: "ReactNode", description: "Under a bar." },
          { name: "disabled", type: "boolean", default: "false", description: "Accepted and ignored: .disabled doesn't change a ProgressView." },
          { name: "aria-label", type: "string", description: 'On the role="progressbar" element; a string label names it otherwise.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />

      <h2>Accessibility</h2>
      <p>
        It is a <code>role=&quot;progressbar&quot;</code>. A bar has <code>aria-valuenow</code>, <code>aria-valuemin</code> 0 and <code>aria-valuemax</code>{" "}
        <code>total</code>; a spinner is <code>aria-busy</code> and named &quot;Loading&quot; unless labelled.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["ProgressView()", "<ProgressView />"],
          ["ProgressView(value:, total:) { label } currentValueLabel: { }", "<ProgressView value total currentValueLabel>label</ProgressView>"],
          [".progressViewStyle(.circular / .linear)", 'progressViewStyle="circular" / "linear"'],
          [".controlSize(.small / .large)", 'controlSize="small" / "large"'],
          [".tint(c)", "tint={c}"],
        ]}
      />
    </article>
  );
}

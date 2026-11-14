"use client";

import { Button, Gauge, List, NavigationPage, NavigationStack, Section, Text } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

function Animated() {
  const [level, setLevel] = useState(0.7);
  return (
    <Example
      backdrop="plain"
      code={`const [level, setLevel] = useState(0.7);

<Gauge value={level} animated currentValueLabel={\`\${Math.round(level * 100)}%\`}>
  Battery
</Gauge>
<Gauge value={level} animated tint={["#FF2D55", "#34C759"]}>
  Gradient
</Gauge>
<Button buttonStyle="plain" onClick={() => setLevel((g) => (g > 0.5 ? 0.2 : 0.9))}>
  Change the gauge
</Button>`}
    >
      <div className="doc-alone">
        <Gauge value={level} animated currentValueLabel={`${Math.round(level * 100)}%`}>
          Battery
        </Gauge>
        <Gauge value={level} animated tint={["#FF2D55", "#34C759"]}>
          Gradient
        </Gauge>
        <div>
          <Button buttonStyle="plain" onClick={() => setLevel((g) => (g > 0.5 ? 0.2 : 0.9))}>
            Change the gauge
          </Button>
        </div>
      </div>
    </Example>
  );
}

function InList() {
  const [level, setLevel] = useState(0.7);
  const [animated, setAnimated] = useState(false);
  return (
    <Example
      backdrop="plain"
      code={`<NavigationStack
  root={
    <NavigationPage title="Device">
      <List>
        <Section header="Gauge">
          <Gauge value={level} animated={animated} currentValueLabel={\`\${Math.round(level * 100)}%\`} minimumValueLabel="0" maximumValueLabel="1">
            <Text>Battery</Text>
          </Gauge>
          <Gauge value={level} animated={animated} gaugeStyle="accessoryLinearCapacity">
            <Text>Battery</Text>
          </Gauge>
          <Button
            buttonStyle="plain"
            onClick={() => {
              setAnimated(true);
              setLevel((g) => (g > 0.5 ? 0.2 : 0.9));
            }}
          >
            Change the gauge (withAnimation)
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
            <NavigationPage title="Device">
              <List>
                <Section header="Gauge">
                  <Gauge value={level} animated={animated} currentValueLabel={`${Math.round(level * 100)}%`} minimumValueLabel="0" maximumValueLabel="1">
                    <Text>Battery</Text>
                  </Gauge>
                  <Gauge value={level} animated={animated} gaugeStyle="accessoryLinearCapacity">
                    <Text>Battery</Text>
                  </Gauge>
                  <Button
                    buttonStyle="plain"
                    onClick={() => {
                      setAnimated(true);
                      setLevel((g) => (g > 0.5 ? 0.2 : 0.9));
                    }}
                  >
                    Change the gauge (withAnimation)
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
        <code>automatic</code> is <code>linearCapacity</code>, a thick bar with the label (children) over it. The accessory styles are the compact ones iOS draws in
        a widget: <code>accessoryLinear</code> is a line with a dot at the value, <code>accessoryLinearCapacity</code> a thin bar, and the circular ones are an open
        ring with a dot or a closed ring that fills.
      </p>
      <Example
        backdrop="plain"
        code={`<Gauge value={0.62} minimumValueLabel="0" maximumValueLabel="128 GB">Storage</Gauge>
<Gauge value={0.4} gaugeStyle="accessoryLinear" minimumValueLabel="0" maximumValueLabel="1" aria-label="Load" />
<Gauge value={0.75} gaugeStyle="accessoryLinearCapacity">Steps</Gauge>
<Gauge value={21} in={[10, 30]} gaugeStyle="accessoryCircular" currentValueLabel="21" minimumValueLabel="10" maximumValueLabel="30">
  Temperature
</Gauge>
<Gauge value={0.8} gaugeStyle="accessoryCircularCapacity" tint="#0088FF" aria-label="Done">80</Gauge>`}
      >
        <div className="doc-alone">
          <Gauge value={0.62} minimumValueLabel="0" maximumValueLabel="128 GB">
            Storage
          </Gauge>
          <Gauge value={0.4} gaugeStyle="accessoryLinear" minimumValueLabel="0" maximumValueLabel="1" aria-label="Load" />
          <Gauge value={0.75} gaugeStyle="accessoryLinearCapacity">
            Steps
          </Gauge>
        </div>
        <div className="example__row">
          <Gauge value={21} in={[10, 30]} gaugeStyle="accessoryCircular" currentValueLabel="21" minimumValueLabel="10" maximumValueLabel="30">
            Temperature
          </Gauge>
          <Gauge value={0.8} gaugeStyle="accessoryCircularCapacity" tint="#0088FF" aria-label="Done">
            80
          </Gauge>
        </div>
      </Example>

      <h2>Animated</h2>
      <p>
        With <code>animated</code> (a change under <code>withAnimation</code>) the default bar eases to a new value on a critically damped spring, on the
        compositor. Without it, and in the accessory styles, a change is a step. A <code>tint</code> array is a gradient whose stops span the whole bar, whatever
        the value.
      </p>
      <Animated />

      <h2>In a List</h2>
      <InList />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "Required. Clamped to the range." },
          { name: "in", type: "readonly [number, number]", default: "[0, 1]", description: "The range." },
          {
            name: "gaugeStyle",
            type: '"automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity"',
            default: '"automatic"',
            description: "automatic is linearCapacity. accessoryLinearCapacity is drawn as a ProgressView bar.",
          },
          { name: "children", type: "ReactNode", description: "The label: over the bar, in the open ring when there is no currentValueLabel, in the closed ring's center." },
          { name: "currentValueLabel", type: "ReactNode", description: "The value as text: under the bar, in the ring." },
          { name: "minimumValueLabel", type: "ReactNode", description: "The low end's label, beside the bar or under the ring." },
          { name: "maximumValueLabel", type: "ReactNode", description: "The high end's label." },
          { name: "tint", type: "string | readonly string[]", description: "A colour, or a gradient's colours across the whole default bar (the accessory styles take a single colour)." },
          { name: "animated", type: "boolean", default: "false", description: "The default bar eases to a new value on a spring." },
          { name: "disabled", type: "boolean", default: "false", description: "Accepted and ignored: .disabled doesn't change a Gauge." },
          { name: "aria-label", type: "string", description: 'On the role="meter" element; a string label names it otherwise.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the same element." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Gauge(value:, in:) { label } currentValueLabel: { }", "<Gauge value in currentValueLabel>label</Gauge>"],
          ["minimumValueLabel: { } maximumValueLabel: { }", "minimumValueLabel maximumValueLabel"],
          [".gaugeStyle(.accessoryCircular)", 'gaugeStyle="accessoryCircular"'],
          [".tint(Gradient(colors: [a, b]))", "tint={[a, b]}"],
          ["withAnimation { value = x } on a Gauge", "animated"],
        ]}
      />
    </article>
  );
}

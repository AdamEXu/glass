"use client";

import { Stepper } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

function WithValue() {
  const [guests, setGuests] = useState(2);
  return (
    <Example
      code={`const [guests, setGuests] = useState(2);

<Stepper label={\`Guests: \${guests}\`} value={guests} onValueChange={setGuests} min={1} max={8} />
<Stepper label="Quantity" labelHidden defaultValue={5} step={5} min={0} />`}
    >
      <div className="doc-stack">
        <Stepper label={`Guests: ${guests}`} value={guests} onValueChange={setGuests} min={1} max={8} />
        <Stepper label="Quantity" labelHidden defaultValue={5} step={5} min={0} />
      </div>
    </Example>
  );
}

function Manual() {
  const [page, setPage] = useState(1);
  return (
    <Example
      code={`const [page, setPage] = useState(1);

<Stepper
  label={\`Page \${page}\`}
  onIncrement={() => setPage(page + 1)}
  onDecrement={() => setPage(Math.max(1, page - 1))}
  incrementLabel="Next page"
  decrementLabel="Previous page"
/>`}
    >
      <div className="doc-stack">
        <Stepper
          label={`Page ${page}`}
          onIncrement={() => setPage(page + 1)}
          onDecrement={() => setPage(Math.max(1, page - 1))}
          incrementLabel="Next page"
          decrementLabel="Previous page"
        />
      </div>
    </Example>
  );
}

export default function StepperDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Stepper"
        summary="Increment and decrement buttons with the system's press and repeat timing. Flat, as on iOS: no glass, so it looks the same in every browser."
        importLine={`import { Stepper } from "@adamexu/glass";`}
      />

      <h2>With a value</h2>
      <p>
        The label sits at the leading edge and the control at the trailing one. At <code>min</code> or <code>max</code> that side dims and stops; a step past an
        end lands on it. <code>labelHidden</code> only speaks the label and puts the control at the leading edge on its stronger fill.
      </p>
      <WithValue />

      <h2>Manual form</h2>
      <p>With <code>onIncrement</code> and <code>onDecrement</code> the stepper keeps no value of its own, and neither side ever dims.</p>
      <Manual />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "Controlled value." },
          { name: "defaultValue", type: "number", default: "0", description: "Initial value when uncontrolled." },
          { name: "onValueChange", type: "(value: number) => void", description: "Each step, including each repeat while held." },
          { name: "min", type: "number", default: "-Infinity", description: "An end dims its side and stops there; a step past it lands on it." },
          { name: "max", type: "number", default: "Infinity", description: "As min." },
          { name: "step", type: "number", default: "1", description: "The size of one step." },
          { name: "onIncrement", type: "() => void", description: "The manual form: no value of its own, neither side ever dims." },
          { name: "onDecrement", type: "() => void", description: "The manual form's other side." },
          { name: "label", type: "ReactNode", description: "At the leading edge, the control at the trailing one." },
          { name: "labelHidden", type: "boolean", default: "false", description: "The label is only spoken; the control sits at the leading edge on its stronger fill." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding. It looks the same, as on iOS." },
          { name: "incrementLabel", type: "string", default: '"Increment"', description: "The manual form's button name." },
          { name: "decrementLabel", type: "string", default: '"Decrement"', description: "The manual form's button name." },
          { name: "name", type: "string", description: "A hidden input holding the value." },
          { name: "id, aria-*", type: "string", description: 'On the role="spinbutton" (the manual form: on its role="group").' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        A press shows at once and acts when it lifts, on the side under the finger; released off the control it does nothing. Held, it repeats from touch-down:
        after 506 ms, five times at 501 ms, fourteen at 102 ms, then every 52 ms.
      </p>
      <p>
        With a value it is a <code>role=&quot;spinbutton&quot;</code>: ArrowUp and ArrowRight step up, ArrowDown and ArrowLeft step down, Home and End jump to a
        finite min or max. The manual form is two buttons in a <code>role=&quot;group&quot;</code>, and the arrow keys step it too.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Stepper(title, value:, in:, step:)", "<Stepper label value min max step onValueChange>"],
          ["Stepper(title) { } onDecrement: { }", "<Stepper label onIncrement onDecrement>"],
          [".labelsHidden()", "labelHidden"],
        ]}
      />
    </article>
  );
}

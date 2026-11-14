"use client";

import { List, NavigationPage, NavigationStack, Section, Stepper, Text } from "@adamexu/glass";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

function WithValue() {
  const [guests, setGuests] = useState(2);
  return (
    <Example
      backdrop="plain"
      code={`const [guests, setGuests] = useState(2);

<Stepper value={guests} onChange={setGuests} in={[1, 8]}>
  Guests: {guests}
</Stepper>
<Stepper defaultValue={5} step={5} in={[0, 50]} labelsHidden aria-label="Quantity">
  Quantity
</Stepper>`}
    >
      <div className="doc-alone">
        <Stepper value={guests} onChange={setGuests} in={[1, 8]}>
          Guests: {guests}
        </Stepper>
        <Stepper defaultValue={5} step={5} in={[0, 50]} labelsHidden aria-label="Quantity">
          Quantity
        </Stepper>
      </div>
    </Example>
  );
}

function Manual() {
  const [page, setPage] = useState(1);
  return (
    <Example
      backdrop="plain"
      code={`const [page, setPage] = useState(1);

<Stepper onIncrement={() => setPage(page + 1)} onDecrement={() => setPage(Math.max(1, page - 1))}>
  Page {page}
</Stepper>`}
    >
      <div className="doc-alone">
        <Stepper onIncrement={() => setPage(page + 1)} onDecrement={() => setPage(Math.max(1, page - 1))}>
          Page {page}
        </Stepper>
      </div>
    </Example>
  );
}

function InList() {
  const [quantity, setQuantity] = useState(3);
  const [tens, setTens] = useState(20);
  return (
    <Example
      backdrop="plain"
      code={`const [quantity, setQuantity] = useState(3);
const [tens, setTens] = useState(20);

<NavigationStack
  root={
    <NavigationPage title="Order">
      <List>
        <Section header="Stepper">
          <Stepper value={quantity} onChange={setQuantity} in={[0, 10]}>
            <Text>Quantity: {quantity}</Text>
          </Stepper>
          <Stepper value={tens} onChange={setTens} in={[0, 25]} step={10}>
            <Text>By tens: {tens}</Text>
          </Stepper>
          <Stepper defaultValue={3} disabled>
            <Text>Disabled</Text>
          </Stepper>
        </Section>
      </List>
    </NavigationPage>
  }
/>`}
    >
      <Phone>
        <NavigationStack
          root={
            <NavigationPage title="Order">
              <List>
                <Section header="Stepper">
                  <Stepper value={quantity} onChange={setQuantity} in={[0, 10]}>
                    <Text>Quantity: {quantity}</Text>
                  </Stepper>
                  <Stepper value={tens} onChange={setTens} in={[0, 25]} step={10}>
                    <Text>By tens: {tens}</Text>
                  </Stepper>
                  <Stepper defaultValue={3} disabled>
                    <Text>Disabled</Text>
                  </Stepper>
                </Section>
              </List>
            </NavigationPage>
          }
        />
      </Phone>
    </Example>
  );
}

export default function StepperDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Stepper"
        summary="Increment and decrement buttons with the system's press and repeat timing. Flat, as on iOS: no glass."
        importLine={`import { Stepper } from "@adamexu/glass";`}
      />

      <h2>With a value</h2>
      <p>
        The label (children) sits at the leading edge and the control at the trailing one. At an end of <code>in</code> that side dims and stops; a step past an
        end lands on it. <code>labelsHidden</code> only speaks the label and puts the control at the leading edge on its stronger fill.
      </p>
      <WithValue />

      <h2>Manual form</h2>
      <p>
        With <code>onIncrement</code> and <code>onDecrement</code> the stepper keeps no value of its own, and neither side ever dims.
      </p>
      <Manual />

      <h2>In a List</h2>
      <p>
        In a List&apos;s row the scroll view gets the touch first: the press shows 190 ms after touch-down (a quick tap shows nothing but still steps), the first
        repeat comes at 666 ms, and a vertical drag before the press shows scrolls the list instead.
      </p>
      <InList />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "value", type: "number", description: "Controlled value." },
          { name: "defaultValue", type: "number", default: "0", description: "Initial value when uncontrolled." },
          { name: "onChange", type: "(value: number) => void", description: "Each step, including each repeat while held." },
          { name: "in", type: "readonly [number, number]", default: "[-Infinity, Infinity]", description: "The range. An end dims its side and stops there; a step past it lands on it." },
          { name: "step", type: "number", default: "1", description: "The size of one step." },
          { name: "onIncrement", type: "() => void", description: "The manual form: no value of its own, neither side ever dims." },
          { name: "onDecrement", type: "() => void", description: "The manual form's other side." },
          { name: "disabled", type: "boolean", default: "false", description: "Stops responding. It looks the same, as on iOS." },
          { name: "labelsHidden", type: "boolean", default: "false", description: "The label is only spoken; the control sits at the leading edge on its stronger fill." },
          { name: "children", type: "ReactNode", description: "The label, at the leading edge." },
          { name: "aria-label", type: "string", description: 'Names the role="group"; a string label names it otherwise.' },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        A press shows at once and acts when it lifts, on the side under the finger; a finger slid off the control only pauses it. Held, it repeats from
        touch-down: after 506 ms, five times at 501 ms, fourteen at 102 ms, then every 52 ms.
      </p>
      <p>
        It is a <code>role=&quot;group&quot;</code> of two buttons named Decrement and Increment. Each takes focus, and Enter or Space steps once. A side at its end
        is <code>aria-disabled</code>.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["Stepper(title, value:, in:, step:)", "<Stepper value onChange in step>title</Stepper>"],
          ["Stepper(title) { } onDecrement: { }", "<Stepper onIncrement onDecrement>title</Stepper>"],
          [".labelsHidden()", "labelsHidden"],
          [".disabled(true)", "disabled"],
        ]}
      />
    </article>
  );
}

"use client";

import { Button } from "@adamexu/glass";
import { Heart, Plus } from "lucide-react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

export default function ButtonDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Button"
        summary="The system button styles as a real <button>. The glass variants are interactive glass: they scale, glow under the finger and spring back. The others are flat fills that fade while pressed."
        importLine={`import { Button } from "@adamexu/glass";`}
      />

      <h2>Variants</h2>
      <Example
        code={`<Button variant="glassProminent" tint="#ff5a1f">Continue</Button>
<Button variant="glass">Cancel</Button>
<Button variant="borderedProminent">Bordered</Button>
<Button variant="bordered">Secondary</Button>
<Button variant="borderless" icon={<Plus />}>Add</Button>
<Button variant="plain">Plain</Button>`}
      >
        <div className="example__row">
          <Button variant="glassProminent" tint="#ff5a1f">
            Continue
          </Button>
          <Button variant="glass">Cancel</Button>
          <Button variant="borderedProminent">Bordered</Button>
          <Button variant="bordered">Secondary</Button>
          <Button variant="borderless" icon={<Plus size={18} />}>
            Add
          </Button>
          <Button variant="plain">Plain</Button>
        </div>
      </Example>

      <h2>Sizes and shapes</h2>
      <Example
        code={`<Button size="mini">Mini</Button>
<Button size="large">Large</Button>
<Button size="extraLarge">Extra large</Button>
<Button shape="circle" icon={<Heart />} aria-label="Like" />`}
      >
        <div className="example__row">
          <Button size="mini">Mini</Button>
          <Button size="small">Small</Button>
          <Button size="large">Large</Button>
          <Button size="extraLarge">Extra large</Button>
          <Button shape="circle" size="large" icon={<Heart size={20} />} aria-label="Like" />
        </div>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "variant", type: '"glass" | "glassProminent" | "bordered" | "borderedProminent" | "borderless" | "plain"', default: '"glass"', description: "The button style." },
          { name: "size", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', default: '"regular"', description: "The control size." },
          { name: "shape", type: '"automatic" | "capsule" | "circle" | { radius: number }', default: '"automatic"', description: "The button's shape." },
          { name: "tint", type: "string", description: "Any CSS colour. Prominent labels are always white, so pick a dark enough tint." },
          { name: "destructive", type: "boolean", default: "false", description: "Draws the label in the destructive red." },
          { name: "icon", type: "ReactNode", description: "Drawn at round(1.2 x font size) before the label. With no label the button is icon only: give it an aria-label." },
          { name: "...rest", type: "ButtonHTMLAttributes", description: "type, disabled, onClick, form props, aria-*. className and style go on the outer box." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".buttonStyle(.glass) / .glassProminent", '<Button variant="glass"> / "glassProminent"'],
          [".controlSize(.large)", 'size="large"'],
        ]}
      />
    </article>
  );
}

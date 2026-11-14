"use client";

import { Glass } from "@adamexu/glass";
import { Heart } from "lucide-react";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";

export default function GlassDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Glass"
        summary="A piece of Liquid Glass in any shape: regular or clear, tinted, and interactive under a finger. It is a div, so it takes children, handlers and aria props."
        importLine={`import { Glass } from "@adamexu/glass";`}
      />

      <h2>Variants</h2>
      <p>
        <code>regular</code> is the default material. <code>clear</code> is more transparent, for glass over media. A <code>tint</code> colours either one.
      </p>
      <Example
        code={`<Glass>Regular</Glass>
<Glass variant="clear">Clear</Glass>
<Glass tint="#ff5a1f">Tinted</Glass>
<Glass variant="clear" tint="#2b55ff">Clear tinted</Glass>`}
      >
        <div className="example__row">
          <Glass className="doc-chip">Regular</Glass>
          <Glass variant="clear" className="doc-chip">
            Clear
          </Glass>
          <Glass tint="#ff5a1f" className="doc-chip">
            Tinted
          </Glass>
          <Glass variant="clear" tint="#2b55ff" className="doc-chip">
            Clear tinted
          </Glass>
        </div>
      </Example>

      <h2>Shapes and press</h2>
      <p>
        The default shape is a capsule. A radius gives a rounded rectangle with continuous corners unless you ask for circular ones. <code>interactive</code> glass
        scales, leans after the finger and lights up while pressed: press these.
      </p>
      <Example
        code={`<Glass interactive>Capsule</Glass>
<Glass interactive shape={{ radius: 16 }}>Radius 16</Glass>
<Glass interactive shape={{ radius: 16, corners: "circular" }}>Circular corners</Glass>
<Glass interactive shape="circle" width={56} height={56} role="button" aria-label="Like">
  <Heart />
</Glass>`}
      >
        <div className="example__row">
          <Glass interactive className="doc-chip">
            Capsule
          </Glass>
          <Glass interactive shape={{ radius: 16 }} className="doc-chip">
            Radius 16
          </Glass>
          <Glass interactive shape={{ radius: 16, corners: "circular" }} className="doc-chip">
            Circular corners
          </Glass>
          <Glass interactive shape="circle" width={56} height={56} role="button" aria-label="Like" className="doc-chip" style={{ padding: 0 }}>
            <Heart size={24} strokeWidth={2} />
          </Glass>
        </div>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "variant", type: '"regular" | "clear"', default: '"regular"', description: "The material." },
          { name: "tint", type: "string", description: "Any CSS colour." },
          { name: "interactive", type: "boolean", default: "false", description: "Press response: it scales, leans after the finger and lights up." },
          {
            name: "shape",
            type: '"capsule" | "circle" | { radius: number; corners?: "continuous" | "circular" }',
            default: '"capsule"',
            description: "The outline. A radius gives a rounded rectangle; its corners default to continuous.",
          },
          { name: "width", type: "number", description: "An explicit size. Without it the element's laid-out size is measured (and not written back)." },
          { name: "height", type: "number", description: "As width." },
          { name: "moving", type: "boolean", default: "false", description: "For glass that moves or scales every frame: fixed margins and whole maps." },
          { name: "glassId", type: "string", description: "Inside a GlassContainer: matches this glass across changes, for morphs." },
          { name: "union", type: "string", description: "Inside a GlassContainer: glass with one union id is drawn as one shape over their frames." },
          { name: "transition", type: '"matchedGeometry" | "materialize" | "identity"', description: "Inside a GlassContainer: how it appears and leaves." },
          { name: "ref", type: "Ref<HTMLDivElement>", description: "The glass element." },
          { name: "...rest", type: "HTMLAttributes<HTMLDivElement>", description: "className, style, handlers, aria-*." },
        ]}
      />

      <h2>Fading and clipping</h2>
      <p>
        Glass reads the page behind it. An ancestor with <code>opacity</code> below 1, a <code>filter</code>, <code>mask-image</code>, <code>clip-path</code>,{" "}
        <code>backdrop-filter</code> or a <code>mix-blend-mode</code> cuts it off from that page, and development builds warn once per glass. To fade glass, set{" "}
        <code>--glass-alpha</code> (0 to 1) on the glass itself: it fades its layers without cutting it off.
      </p>
      <Note>Under reduced motion a press neither scales nor leans; the light stays. Under reduced transparency the glass is an opaque material.</Note>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".glassEffect(.regular, in: .capsule)", "<Glass>"],
          [".glassEffect(.clear.tint(c).interactive(), in: .circle)", '<Glass variant="clear" tint={c} interactive shape="circle">'],
          [".glassEffect(in: .rect(cornerRadius: 16))", "<Glass shape={{ radius: 16 }}>"],
        ]}
      />
    </article>
  );
}

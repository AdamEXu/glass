"use client";

import { GlassEffect } from "@adamexu/glass";
import { Heart } from "lucide-react";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";

export default function GlassEffectDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="GlassEffect"
        summary="A piece of Liquid Glass on a fixed frame, as SwiftUI's .glassEffect(_:in:): regular, clear or identity, tinted, interactive under a finger, in a capsule, circle or rounded rectangle. It is a div, so it takes children, handlers and aria props."
        importLine={`import { GlassEffect } from "@adamexu/glass";`}
      />

      <h2>Variants</h2>
      <p>
        <code>regular</code> is the default material. <code>clear</code> is more transparent, for glass over media. A <code>tint</code> colours either one.{" "}
        <code>identity</code> draws no glass at all, only the content, as SwiftUI&apos;s <code>.identity</code> does to turn the effect off.
      </p>
      <Example
        code={`<GlassEffect width={150} height={56}>Regular</GlassEffect>
<GlassEffect glass={{ variant: "clear" }} width={150} height={56}>Clear</GlassEffect>
<GlassEffect glass={{ tint: "#0a84ff" }} width={150} height={56}>Tinted</GlassEffect>
<GlassEffect glass={{ variant: "identity" }} width={150} height={56}>Identity</GlassEffect>`}
      >
        <div className="example__row">
          <GlassEffect width={150} height={56}>
            Regular
          </GlassEffect>
          <GlassEffect glass={{ variant: "clear" }} width={150} height={56}>
            Clear
          </GlassEffect>
          <GlassEffect glass={{ tint: "#0a84ff" }} width={150} height={56}>
            Tinted
          </GlassEffect>
          <GlassEffect glass={{ variant: "identity" }} width={150} height={56}>
            Identity
          </GlassEffect>
        </div>
      </Example>

      <h2>Shapes and press</h2>
      <p>
        The default shape is a capsule. <code>rect</code> takes a <code>cornerRadius</code>, with continuous corners unless its <code>style</code> is{" "}
        <code>circular</code>. <code>interactive</code> glass swells, leans after the finger and lights up where it is pressed: press these.
      </p>
      <Example
        code={`<GlassEffect glass={{ interactive: true }} width={200} height={56}>Capsule</GlassEffect>
<GlassEffect glass={{ interactive: true }} shape={{ type: "circle" }} width={64} height={64}>
  <Heart size={24} strokeWidth={2} />
</GlassEffect>
<GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: 20 }} width={140} height={96}>
  Continuous
</GlassEffect>
<GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: 20, style: "circular" }} width={140} height={96}>
  Circular
</GlassEffect>`}
      >
        <div className="example__row">
          <GlassEffect glass={{ interactive: true }} width={200} height={56}>
            Capsule
          </GlassEffect>
          <GlassEffect glass={{ interactive: true }} shape={{ type: "circle" }} width={64} height={64}>
            <Heart size={24} strokeWidth={2} />
          </GlassEffect>
        </div>
        <div className="example__row">
          <GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: 20 }} width={140} height={96}>
            Continuous
          </GlassEffect>
          <GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: 20, style: "circular" }} width={140} height={96}>
            Circular
          </GlassEffect>
        </div>
      </Example>

      <h2>Size</h2>
      <p>
        <code>width</code> and <code>height</code> are required, in CSS px: the frame SwiftUI would lay the glass out in. The glass does not measure its
        content, so size it as you would with <code>.frame(width:height:)</code>. Content is centred, in the label colour of the scheme (black in light, white in
        dark). Regular glass whose shorter side is 80 or more casts a soft shadow.
      </p>
      <Example
        code={`<GlassEffect shape={{ type: "rect", cornerRadius: 36 }} width={260} height={180}>
  Liquid Glass
</GlassEffect>`}
      >
        <GlassEffect shape={{ type: "rect", cornerRadius: 36 }} width={260} height={180}>
          Liquid Glass
        </GlassEffect>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "width", type: "number", description: "Required. The frame's width." },
          { name: "height", type: "number", description: "Required. The frame's height." },
          {
            name: "glass",
            type: '{ variant?: "regular" | "clear" | "identity"; tint?: string; interactive?: boolean }',
            default: "{}",
            description: "SwiftUI's Glass: the variant (regular by default), .tint(_:) with any CSS colour, and .interactive().",
          },
          {
            name: "shape",
            type: '{ type: "capsule"; style?: CornerStyle } | { type: "circle" } | { type: "rect"; cornerRadius: number; style?: CornerStyle }',
            default: '{ type: "capsule" }',
            description: 'The shape of .glassEffect(_:in:). CornerStyle is "continuous" (the default) or "circular".',
          },
          { name: "id", type: "string", description: "Inside a GlassEffectContainer: .glassEffectID, matching this glass across changes for morphs." },
          { name: "union", type: "string", description: "Inside a GlassEffectContainer: .glassEffectUnion, glass of one union id drawn as one shape over their frames." },
          {
            name: "transition",
            type: '"matchedGeometry" | "materialize" | "identity"',
            default: '"matchedGeometry"',
            description: "Inside a GlassEffectContainer: .glassEffectTransition, how it appears and leaves.",
          },
          { name: "standalone", type: "boolean", default: "false", description: "Draw as glass of its own, even inside a GlassEffectContainer or a GlassGroup." },
          {
            name: "margin",
            type: "number",
            description: "How far the filter layer reaches past the shape on every side. By default 40, cut back to the viewport. A fixed value suits glass that moves or scales every frame: its maps are not rebuilt as it does.",
          },
          { name: "scales", type: "boolean", default: "false", description: "For glass drawn scaled at times: its maps stay whole images, which scale smoothly. Implied by a fixed margin." },
          { name: "children", type: "ReactNode", description: "The content, centred on the glass." },
          { name: "className", type: "string", description: "On the glass element." },
          { name: "style", type: "CSSProperties", description: "On the glass element, for placement." },
          { name: "...rest", type: "HTMLAttributes<HTMLDivElement>", description: "Handlers, role, aria-*, tabIndex." },
        ]}
      />

      <h2>Fading and clipping</h2>
      <p>
        Glass reads the page behind it. An ancestor with <code>opacity</code> below 1, a <code>filter</code>, <code>mask-image</code>, <code>clip-path</code>,{" "}
        <code>backdrop-filter</code> or a <code>mix-blend-mode</code> cuts it off from that page. To fade the material, set <code>--glass-alpha</code> (0 to 1)
        on the glass itself: it fades its filter layers without cutting them off. Its content keeps its own opacity.
      </p>
      <Note>Glass is drawn with SVG filters on backdrop-filter, which only Chromium browsers run. Other browsers are not supported, and there is no fallback.</Note>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".glassEffect()", "<GlassEffect width={w} height={h}>"],
          [".frame(width: w, height: h)", "width={w} height={h}"],
          [".glassEffect(.clear.tint(c).interactive(), in: .circle)", '<GlassEffect glass={{ variant: "clear", tint: c, interactive: true }} shape={{ type: "circle" }}>'],
          [".glassEffect(in: .rect(cornerRadius: 16))", '<GlassEffect shape={{ type: "rect", cornerRadius: 16 }}>'],
          [".rect(cornerRadius: 16, style: .circular)", 'shape={{ type: "rect", cornerRadius: 16, style: "circular" }}'],
          [".glassEffect(.identity)", '<GlassEffect glass={{ variant: "identity" }}>'],
        ]}
      />
    </article>
  );
}

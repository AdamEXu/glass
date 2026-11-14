"use client";

import { Button, Glass, GlassGroup, GlassSurface, isGlassSupported } from "@adamexu/glass";
import { Bell, Heart, Share } from "lucide-react";
import { useSyncExternalStore } from "react";
import { DocHeader, Example, PropsTable } from "../ui";

const subscribeNever = () => () => {};

function Supported() {
  const supported = useSyncExternalStore(subscribeNever, isGlassSupported, () => false);
  return <span className="doc-readout">isGlassSupported() = {String(supported)}</span>;
}

export default function GlassSurfaceDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="GlassSurface"
        summary="Two ways to keep a page full of glass cheap while it scrolls. GlassSurface draws its glass once at rest and scrolls it for free; GlassGroup lets plain glass share filters."
        importLine={`import { GlassGroup, GlassSurface, isGlassSupported } from "@adamexu/glass";`}
      />

      <h2>GlassSurface</h2>
      <p>
        A region whose glass is drawn once at rest and scrolls with the page at no per-frame cost: a list, a settings page, a card of controls. Without{" "}
        <code>rigid</code>, what lies under the surface must be a flat colour. With <code>rigid</code>, the backdrop is inside the surface and scrolls with it,
        so it can be anything. Every example stage on this site is a rigid surface.
      </p>
      <Example
        code={`<GlassSurface rigid style={{ position: "relative" }}>
  <div className="artwork" />
  <Glass interactive>Drawn once, scrolls for free</Glass>
  <Button variant="glassProminent" tint="#2b55ff">Continue</Button>
</GlassSurface>`}
      >
        <Glass interactive className="doc-chip">
          Drawn once, scrolls for free
        </Glass>
        <Button variant="glassProminent" tint="#2b55ff">
          Continue
        </Button>
      </Example>
      <PropsTable
        title="GlassSurface"
        rows={[
          { name: "rigid", type: "boolean", default: "false", description: "The backdrop is inside the surface and scrolls with it, so it need not be a flat colour." },
          { name: "ref", type: "Ref<HTMLDivElement>", description: "The surface element." },
          { name: "...rest", type: "HTMLAttributes<HTMLDivElement>", description: "className, style, handlers, aria-*." },
        ]}
      />

      <h2>GlassGroup</h2>
      <p>
        Plain glass inside a group shares filters while the page scrolls: one stack per band instead of one per glass. Nothing merges, and every glass keeps its
        own material. Use it for many separate pieces of glass that scroll together, such as a toolbar of buttons.
      </p>
      <Example
        backdrop="stripes"
        code={`<GlassGroup style={{ display: "flex", gap: 12 }}>
  <Button variant="glass" shape="circle" icon={<Heart />} aria-label="Like" />
  <Button variant="glass" shape="circle" icon={<Share />} aria-label="Share" />
  <Button variant="glass" shape="circle" icon={<Bell />} aria-label="Notify" />
  <Button variant="glass">Follow</Button>
</GlassGroup>`}
      >
        <GlassGroup style={{ display: "flex", gap: 12 }}>
          <Button variant="glass" shape="circle" icon={<Heart size={18} strokeWidth={2.25} />} aria-label="Like" />
          <Button variant="glass" shape="circle" icon={<Share size={18} strokeWidth={2.25} />} aria-label="Share" />
          <Button variant="glass" shape="circle" icon={<Bell size={18} strokeWidth={2.25} />} aria-label="Notify" />
          <Button variant="glass">Follow</Button>
        </GlassGroup>
      </Example>
      <PropsTable
        title="GlassGroup"
        rows={[
          { name: "className", type: "string", description: "On the group element." },
          { name: "style", type: "CSSProperties", description: "On the group element." },
          { name: "children", type: "ReactNode", description: "The glass that shares filters." },
        ]}
      />

      <h2>isGlassSupported</h2>
      <p>
        <code>isGlassSupported(): boolean</code> is true in Chromium browsers (detected by their user agent brands) and false on the server and everywhere else,
        where components draw the frosted fallback. It differs between the server and the browser, so read it after hydration, not during the first render.
      </p>
      <Example
        backdrop="plain"
        code={`const supported = useSyncExternalStore(() => () => {}, isGlassSupported, () => false);`}
      >
        <Supported />
      </Example>
    </article>
  );
}

"use client";

import { BakeProvider, Button, GlassGroup, useBakeRoot } from "@adamexu/glass";
import { Heart, Plus, Share } from "lucide-react";
import { useRef } from "react";
import { DocHeader, Example, Note, PropsTable } from "../ui";

function BakedButtons() {
  const root = useRef<HTMLDivElement>(null);
  const bake = useBakeRoot(root, { rigid: true });
  return (
    <BakeProvider value={bake}>
      <div ref={root} className="doc-bake-root">
        <div className="example__art" aria-hidden="true">
          <span />
          <span />
        </div>
        <GlassGroup className="doc-bake-root__buttons">
          <Button buttonStyle="glass">Button</Button>
          <Button buttonStyle="glass" icon={Heart}>
            Favorite
          </Button>
          <Button buttonStyle="glass" icon={Plus} borderShape="circle" labelStyle="iconOnly">
            Add
          </Button>
          <Button buttonStyle="glass" icon={Share} labelStyle="iconOnly">
            Share
          </Button>
          <Button buttonStyle="glassProminent" tint="#ff375f">
            Continue
          </Button>
        </GlassGroup>
      </div>
    </BakeProvider>
  );
}

export default function GlassGroupDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="GlassGroup"
        summary="Two ways to keep a page full of glass cheap while it scrolls. A bake draws glass whose backdrop moves with it once, at rest, and scrolls it for free; a GlassGroup lets plain glass share filters while the page scrolls."
        importLine={`import { BakeProvider, GlassGroup, OutOfGlassGroup, useBakeRoot } from "@adamexu/glass";`}
      />

      <p>
        Every piece of glass is a backdrop filter, and Chrome runs each one again on every frame the page moves, whatever its size. A page with a few pieces of
        glass never notices. A page with dozens (a grid of buttons, a list of rows with glass in them) drops frames while it scrolls. Both tools here draw the
        same pixels as glass on its own; they only change what it costs.
      </p>

      <h2>Bake</h2>
      <p>
        Glass whose backdrop cannot change under it, because everything it reads scrolls along with it, is drawn once at rest into the page&apos;s own tiles,
        and costs nothing while the page scrolls. <code>useBakeRoot</code> makes a root for what is inside an element; hand it to the glass through{" "}
        <code>BakeProvider</code>. Anything that could change the backdrop puts the glass near it back on its live filters until things have been still for a
        moment: a press, a change to the page, an animation.
      </p>
      <ul>
        <li>
          Without <code>rigid</code>, the root must sit on a flat colour: the nearest opaque background above it, with nothing else painted in between (a list on
          its grouped background).
        </li>
        <li>
          With <code>rigid</code>, the backdrop is inside the root too and scrolls in one piece with its glass, so it can be anything. Give the root its own
          background.
        </li>
      </ul>

      <h2>GlassGroup</h2>
      <p>
        Plain glass inside a group shares filters while the page scrolls: one stack of filters per band instead of one per glass. Nothing merges, every glass
        keeps its own material, and each goes back to its own filters once scrolling stops, so a press only redraws itself. Glass that is baked is not
        batched: a group is for where a bake is off or cannot apply.
      </p>
      <p>
        These stay out of a group and draw their own: glass with a fixed <code>margin</code> or <code>scales</code>, <code>standalone</code> glass, and regular
        glass whose shorter side is 80 or more (it casts a shadow, which must lie under its own glass).
      </p>

      <h2>Together</h2>
      <p>
        A page of buttons that scrolls with its own backdrop: a rigid bake root, with a group around the glass. Glass buttons stand 100 apart, so a press on
        one does not redraw its neighbours: each filter reaches 40 past its glass. Scroll the page and press the buttons.
      </p>
      <Example
        backdrop="plain"
        code={`const root = useRef(null);
const bake = useBakeRoot(root, { rigid: true });

<BakeProvider value={bake}>
  <div ref={root} style={{ position: "relative", isolation: "isolate", background: "var(--surface)" }}>
    <Artwork />
    <GlassGroup style={{ display: "grid", gridTemplateColumns: "repeat(3, max-content)", gap: 100 }}>
      <Button buttonStyle="glass">Button</Button>
      <Button buttonStyle="glass" icon={Heart}>Favorite</Button>
      <Button buttonStyle="glass" icon={Plus} borderShape="circle" labelStyle="iconOnly">Add</Button>
      <Button buttonStyle="glass" icon={Share} labelStyle="iconOnly">Share</Button>
      <Button buttonStyle="glassProminent" tint="#ff375f">Continue</Button>
    </GlassGroup>
  </div>
</BakeProvider>`}
      >
        <BakedButtons />
      </Example>
      <Note>
        Bakes are off with <code>?nobake</code> in the URL, and at a device pixel ratio other than 1, 2 or 4, where a bake could not land on the same pixels.
        There the group does the work.
      </Note>

      <h2>OutOfGlassGroup</h2>
      <p>
        A group&apos;s shared filters are drawn at the back of the group, so anything opaque between the group and its glass would hide them while the page
        scrolls. Glass inside <code>OutOfGlassGroup</code> draws its own layers: wrap a part of the group with opaque content in it, such as a list&apos;s
        rows. For one piece of glass, <code>standalone</code> on the <code>GlassEffect</code> does the same.
      </p>

      <h2>API</h2>
      <PropsTable
        title="useBakeRoot(root, options?)"
        rows={[
          { name: "root", type: "RefObject<HTMLElement | null>", description: "The element whose glass is baked: everything the glass reads must be inside it, or the flat colour under it." },
          { name: "options.rigid", type: "boolean", default: "false", description: "The backdrop is inside the root and scrolls with it, so it need not be a flat colour." },
          { name: "returns", type: "BakeApi | null", description: "The value for BakeProvider. null on the server, on the first render and with ?nobake." },
        ]}
      />
      <PropsTable
        title="BakeProvider"
        rows={[
          { name: "value", type: "BakeApi | null", description: "What useBakeRoot returned. null: the glass inside is not baked." },
          { name: "children", type: "ReactNode", description: "The glass to bake, inside the root." },
        ]}
      />
      <PropsTable
        title="GlassGroup"
        rows={[
          { name: "className", type: "string", description: "On the group element." },
          { name: "style", type: "CSSProperties", description: "On the group element, for layout. The group is position: relative and isolation: isolate unless this says otherwise." },
          { name: "children", type: "ReactNode", description: "The glass that shares filters." },
        ]}
      />
      <PropsTable
        title="OutOfGlassGroup"
        rows={[{ name: "children", type: "ReactNode", description: "Glass that draws its own layers inside a group." }]}
      />
    </article>
  );
}

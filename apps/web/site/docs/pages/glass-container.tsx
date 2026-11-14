"use client";

import { Button, Glass, GlassContainer } from "@adamexu/glass";
import { Bookmark, Heart, Share } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

const ICONS = [
  { id: "like", Icon: Heart, label: "Like" },
  { id: "save", Icon: Bookmark, label: "Save" },
  { id: "share", Icon: Share, label: "Share" },
];

function MergeExample() {
  const [apart, setApart] = useState(false);
  const step = apart ? 80 : 60;
  return (
    <Example
      code={`const [apart, setApart] = useState(false);
const step = apart ? 80 : 60;

<GlassContainer spacing={20} animation="bouncy" style={{ position: "relative", width: 216, height: 56 }}>
  {icons.map(({ id, Icon, label }, i) => (
    <Glass key={id} glassId={id} shape="circle" width={56} height={56} interactive
      role="button" aria-label={label}
      style={{ position: "absolute", top: 0, left: 80 + (i - 1) * step }}>
      <Icon />
    </Glass>
  ))}
</GlassContainer>
<Button onClick={() => setApart(!apart)}>{apart ? "Bring together" : "Spread apart"}</Button>`}
    >
      <GlassContainer spacing={20} animation="bouncy" style={{ position: "relative", width: 216, height: 56 }}>
        {ICONS.map(({ id, Icon, label }, i) => (
          <Glass
            key={id}
            glassId={id}
            shape="circle"
            width={56}
            height={56}
            interactive
            role="button"
            aria-label={label}
            className="doc-chip"
            style={{ position: "absolute", top: 0, left: 80 + (i - 1) * step, padding: 0 }}
          >
            <Icon size={24} strokeWidth={2} />
          </Glass>
        ))}
      </GlassContainer>
      <Button onClick={() => setApart(!apart)}>{apart ? "Bring together" : "Spread apart"}</Button>
    </Example>
  );
}

function AppearExample() {
  const [shown, setShown] = useState(true);
  return (
    <Example
      code={`const [shown, setShown] = useState(true);

<GlassContainer spacing={16} style={{ display: "flex", gap: 8 }}>
  <Glass glassId="all" union="pair">All</Glass>
  <Glass glassId="unread" union="pair">Unread</Glass>
  {shown && <Glass glassId="flagged" transition="materialize">Flagged</Glass>}
</GlassContainer>
<Button onClick={() => setShown(!shown)}>{shown ? "Remove" : "Add"} Flagged</Button>`}
    >
      <GlassContainer spacing={16} style={{ display: "flex", gap: 8 }}>
        <Glass glassId="all" union="pair" className="doc-chip">
          All
        </Glass>
        <Glass glassId="unread" union="pair" className="doc-chip">
          Unread
        </Glass>
        {shown && (
          <Glass glassId="flagged" transition="materialize" className="doc-chip">
            Flagged
          </Glass>
        )}
      </GlassContainer>
      <Button onClick={() => setShown(!shown)}>{shown ? "Remove" : "Add"} Flagged</Button>
    </Example>
  );
}

export default function GlassContainerDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="GlassContainer"
        summary="Glass inside a container is drawn as one piece: members merge where they come within spacing of each other, and morph when they move, change shape, appear or leave."
        importLine={`import { Glass, GlassContainer } from "@adamexu/glass";`}
      />

      <h2>Merge and morph</h2>
      <p>Close together the circles melt into one shape; spread apart they pull away from each other along the container's animation.</p>
      <MergeExample />

      <h2>Union and transitions</h2>
      <p>
        Glass with the same <code>union</code> is drawn as one shape over all their frames. <code>transition</code> sets how a member appears and leaves:{" "}
        <code>materialize</code> (also what happens when it is left out) fades it in and out, <code>matchedGeometry</code> grows it out of the nearest member within <code>spacing</code> and back into it, and <code>identity</code> makes it appear and leave at once.
      </p>
      <AppearExample />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "spacing", type: "number", default: "8", description: "The merge distance: members closer than this melt together." },
          {
            name: "animation",
            type: '"default" | "smooth" | "snappy" | "bouncy" | { response: number; dampingFraction: number } | { linear: number } | null',
            default: '"default"',
            description: "The spring members morph along. null: changes are instant.",
          },
          { name: "draggable", type: "boolean", default: "false", description: "Experimental: members are moved directly every frame." },
          { name: "className", type: "string", description: "On the container element." },
          { name: "style", type: "CSSProperties", description: "On the container element." },
        ]}
      />
      <PropsTable
        title="Glass, inside a container"
        rows={[
          { name: "glassId", type: "string", description: "Matches this glass across changes, for morphs." },
          { name: "union", type: "string", description: "Glass of one union id is drawn as one shape over their frames." },
          { name: "transition", type: '"matchedGeometry" | "materialize" | "identity"', description: "How it appears and leaves. Left out, it materializes." },
        ]}
      />
      <p>Under reduced motion a container applies every change at once.</p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["GlassEffectContainer(spacing: 20)", "<GlassContainer spacing={20}>"],
          [".glassEffectID(id, in: ns)", "glassId={id}"],
          [".glassEffectUnion(id:namespace:)", "union={id}"],
          [".glassEffectTransition(.materialize)", 'transition="materialize"'],
        ]}
      />
    </article>
  );
}

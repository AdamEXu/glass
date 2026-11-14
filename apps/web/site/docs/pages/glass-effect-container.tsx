"use client";

import { Button, GlassEffect, GlassEffectContainer, type GlassTransition, SegmentedPicker } from "@adamexu/glass";
import { Bookmark, Eraser, Heart, Highlighter, Pencil, Plus, Ruler, Share, Star, Sun } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

const ICON = { size: 24, strokeWidth: 2 } as const;

function GlassButton({ label, onClick, ...glass }: { label: string; onClick: () => void } & ComponentProps<typeof GlassEffect>) {
  return (
    <button type="button" aria-label={label} title={label} className="doc-glass-button" onClick={onClick}>
      <GlassEffect {...glass} />
    </button>
  );
}

const ICONS = [
  { id: "like", Icon: Heart },
  { id: "save", Icon: Bookmark },
  { id: "share", Icon: Share },
];

function MergeExample() {
  const [apart, setApart] = useState(false);
  const step = apart ? 80 : 60;
  return (
    <Example
      code={`const [apart, setApart] = useState(false);
const step = apart ? 80 : 60;

<GlassEffectContainer spacing={20} animation="bouncy" style={{ position: "relative", width: 216, height: 56 }}>
  {icons.map(({ id, Icon }, i) => (
    <GlassEffect key={id} id={id} shape={{ type: "circle" }} glass={{ interactive: true }} width={56} height={56}
      style={{ position: "absolute", top: 0, left: 80 + (i - 1) * step }}>
      <Icon size={24} strokeWidth={2} />
    </GlassEffect>
  ))}
</GlassEffectContainer>
<Button buttonStyle="glass" onClick={() => setApart(!apart)}>{apart ? "Bring together" : "Spread apart"}</Button>`}
    >
      <GlassEffectContainer spacing={20} animation="bouncy" style={{ position: "relative", width: 216, height: 56 }}>
        {ICONS.map(({ id, Icon }, i) => (
          <GlassEffect
            key={id}
            id={id}
            shape={{ type: "circle" }}
            glass={{ interactive: true }}
            width={56}
            height={56}
            style={{ position: "absolute", top: 0, left: 80 + (i - 1) * step }}
          >
            <Icon {...ICON} />
          </GlassEffect>
        ))}
      </GlassEffectContainer>
      <Button buttonStyle="glass" onClick={() => setApart(!apart)}>
        {apart ? "Bring together" : "Spread apart"}
      </Button>
    </Example>
  );
}

const TOOLS = [
  { id: "pencil", label: "Pencil", Icon: Pencil },
  { id: "eraser", label: "Eraser", Icon: Eraser },
  { id: "highlighter", label: "Highlighter", Icon: Highlighter },
  { id: "ruler", label: "Ruler", Icon: Ruler },
];

function MorphExample() {
  const [expanded, setExpanded] = useState(false);
  const [tool, setTool] = useState("pencil");
  return (
    <Example
      code={`const [expanded, setExpanded] = useState(false);
const [tool, setTool] = useState("pencil");

<GlassEffectContainer spacing={40} style={{ display: "flex", alignItems: "center", gap: 12, height: 120 }}>
  {expanded && tools.map(({ id, label, Icon }) => (
    <button key={id} type="button" aria-label={label} onClick={() => setTool(id)}>
      <GlassEffect id={id} shape={{ type: "circle" }} width={56} height={56}
        glass={{ interactive: true, tint: tool === id ? "#0a84ff" : undefined }}>
        <Icon size={24} strokeWidth={2} color={tool === id ? "#fff" : undefined} />
      </GlassEffect>
    </button>
  ))}
  <button type="button" aria-label={expanded ? "Collapse" : "Expand"} onClick={() => setExpanded(!expanded)}>
    <GlassEffect id="toggle" shape={{ type: "circle" }} glass={{ interactive: true }} width={64} height={64}>
      <Plus size={24} strokeWidth={2} style={{ transform: \`rotate(\${expanded ? 45 : 0}deg)\` }} />
    </GlassEffect>
  </button>
</GlassEffectContainer>`}
    >
      <GlassEffectContainer spacing={40} style={{ display: "flex", alignItems: "center", gap: 12, height: 120 }}>
        {expanded
          ? TOOLS.map(({ id, label, Icon }) => (
              <GlassButton
                key={id}
                id={id}
                label={label}
                onClick={() => setTool(id)}
                shape={{ type: "circle" }}
                glass={{ interactive: true, tint: tool === id ? "#0a84ff" : undefined }}
                width={56}
                height={56}
              >
                <Icon {...ICON} color={tool === id ? "#fff" : undefined} />
              </GlassButton>
            ))
          : null}
        <GlassButton
          key="toggle"
          id="toggle"
          label={expanded ? "Collapse" : "Expand"}
          onClick={() => setExpanded(!expanded)}
          shape={{ type: "circle" }}
          glass={{ interactive: true }}
          width={64}
          height={64}
        >
          <Plus {...ICON} style={{ transform: `rotate(${expanded ? 45 : 0}deg)`, transition: "transform 0.35s cubic-bezier(.3,1.4,.5,1)" }} />
        </GlassButton>
      </GlassEffectContainer>
    </Example>
  );
}

const UNION_ITEMS = [
  { id: "u1", Icon: Heart },
  { id: "u2", Icon: Star },
  { id: "u3", Icon: Bookmark },
  { id: "u4", Icon: Share },
  { id: "u5", Icon: Pencil },
  { id: "u6", Icon: Sun },
];

type UnionMode = "none" | "pairs" | "halves" | "all";

const unionOf = (mode: UnionMode, index: number) => (mode === "none" ? undefined : mode === "all" ? "all" : mode === "halves" ? `h${index < 3 ? 0 : 1}` : `p${index >> 1}`);

function UnionExample() {
  const [mode, setMode] = useState<UnionMode>("pairs");
  return (
    <Example
      code={`const unionOf = (mode, index) =>
  mode === "none" ? undefined : mode === "all" ? "all" : mode === "halves" ? \`h\${index < 3 ? 0 : 1}\` : \`p\${index >> 1}\`;

<GlassEffectContainer spacing={8} style={{ display: "flex", flexWrap: "wrap", gap: 30, justifyContent: "center" }}>
  {items.map(({ id, Icon }, index) => (
    <GlassEffect key={id} id={id} union={unionOf(mode, index)} width={58} height={58}>
      <Icon size={24} strokeWidth={2} />
    </GlassEffect>
  ))}
</GlassEffectContainer>`}
    >
      <GlassEffectContainer spacing={8} style={{ display: "flex", flexWrap: "wrap", gap: 30, justifyContent: "center" }}>
        {UNION_ITEMS.map(({ id, Icon }, index) => (
          <GlassEffect key={id} id={id} union={unionOf(mode, index)} width={58} height={58}>
            <Icon {...ICON} />
          </GlassEffect>
        ))}
      </GlassEffectContainer>
      <div className="doc-stack">
        <SegmentedPicker
          aria-label="Union"
          selection={mode}
          onChange={setMode}
          segments={[
            { value: "none", label: "None" },
            { value: "pairs", label: "Pairs" },
            { value: "halves", label: "Halves" },
            { value: "all", label: "All" },
          ]}
        />
      </div>
    </Example>
  );
}

const TRANSITIONS: { transition: GlassTransition; note: string }[] = [
  { transition: "matchedGeometry", note: "grows out of its neighbour" },
  { transition: "materialize", note: "fades in from 1.2x" },
  { transition: "identity", note: "appears at once" },
];

function TransitionsExample() {
  const [shown, setShown] = useState(true);
  return (
    <Example
      code={`const [shown, setShown] = useState(true);

<GlassEffectContainer spacing={24} style={{ display: "flex", alignItems: "center", gap: 10, height: 80 }}>
  <GlassEffect id="anchor" shape={{ type: "circle" }} width={64} height={64}>
    <Star size={24} strokeWidth={2} />
  </GlassEffect>
  {shown && (
    <GlassEffect id="extra" transition="materialize" width={150} height={56}>Hello</GlassEffect>
  )}
</GlassEffectContainer>
<Button buttonStyle="glass" onClick={() => setShown(!shown)}>{shown ? "Remove" : "Insert"}</Button>`}
    >
      <div className="doc-transitions">
        {TRANSITIONS.map(({ transition, note }) => (
          <div key={transition} className="doc-transitions__row">
            <span className="doc-readout">
              {transition}
              <br />
              {note}
            </span>
            <GlassEffectContainer spacing={24} style={{ display: "flex", alignItems: "center", gap: 10, height: 80 }}>
              <GlassEffect id="anchor" shape={{ type: "circle" }} width={64} height={64}>
                <Star {...ICON} />
              </GlassEffect>
              {shown ? (
                <GlassEffect id="extra" transition={transition} width={150} height={56}>
                  Hello
                </GlassEffect>
              ) : null}
            </GlassEffectContainer>
          </div>
        ))}
      </div>
      <Button buttonStyle="glass" onClick={() => setShown(!shown)}>
        {shown ? "Remove" : "Insert"}
      </Button>
    </Example>
  );
}

export default function GlassEffectContainerDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="GlassEffectContainer"
        summary="Glass inside a container is drawn as one piece: members merge where they come within spacing of each other, and morph when they move, change shape, appear or leave."
        importLine={`import { GlassEffect, GlassEffectContainer } from "@adamexu/glass";`}
      />

      <h2>Merge and morph</h2>
      <p>
        Every <code>GlassEffect</code> inside a container is a member: the container draws their glass, merged. Close together the circles melt into one shape;
        spread apart they pull away from each other along the container&apos;s animation.
      </p>
      <MergeExample />
      <p>
        An <code>id</code> matches a member across changes. Tools that appear with ids of their own grow out of the button next to them and shrink back into it.
        Tap the plus.
      </p>
      <MorphExample />

      <h2>Union</h2>
      <p>
        Members with the same <code>union</code> are drawn as one shape over all their frames, however far apart.
      </p>
      <UnionExample />

      <h2>Transitions</h2>
      <p>
        <code>transition</code> sets how a member appears and leaves. <code>matchedGeometry</code> (also what happens when it is left out) grows it out of the
        nearest member within <code>spacing</code> and back into it, <code>materialize</code> fades it in and out, and <code>identity</code> makes it appear and
        leave at once.
      </p>
      <TransitionsExample />

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "spacing", type: "number", default: "8", description: "The merge distance: members closer than this melt together." },
          {
            name: "animation",
            type: '"default" | "smooth" | "snappy" | "bouncy" | { response: number; dampingFraction: number } | { linear: number } | null',
            default: '"default"',
            description: "The spring (or linear duration, in seconds) members morph along. null: changes are instant.",
          },
          {
            name: "draggable",
            type: "boolean",
            default: "false",
            description: "Members will be moved directly, every frame (dragged): the glass stays live even at rest, at more cost, so the first touch finds it ready.",
          },
          { name: "tintLayer", type: "boolean", default: "false", description: "Members' tints drawn by a filter of their own: fewer passes, for glass that moves with what is under it." },
          { name: "margin", type: "number", description: "How far the filter layer reaches past the members. By default 40, cut back to the viewport; a fixed value is not cut." },
          { name: "className", type: "string", description: "On the container element." },
          { name: "style", type: "CSSProperties", description: "On the container element, for layout." },
          { name: "children", type: "ReactNode", description: "Members and anything else." },
        ]}
      />
      <PropsTable
        title="GlassEffect, inside a container"
        rows={[
          { name: "id", type: "string", description: "Matches this glass across changes, for morphs. Left out, a member gets an id of its own." },
          { name: "union", type: "string", description: "Glass of one union id is drawn as one shape over their frames." },
          {
            name: "transition",
            type: '"matchedGeometry" | "materialize" | "identity"',
            default: '"matchedGeometry"',
            description: "How it appears and leaves.",
          },
          { name: "standalone", type: "boolean", default: "false", description: "Draw as glass of its own, not merged with the container's." },
        ]}
      />

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["GlassEffectContainer(spacing: 20)", "<GlassEffectContainer spacing={20}>"],
          ["withAnimation(.bouncy)", 'animation="bouncy"'],
          [".glassEffectID(id, in: ns)", "id={id}"],
          [".glassEffectUnion(id: u, namespace: ns)", "union={u}"],
          [".glassEffectTransition(.materialize)", 'transition="materialize"'],
        ]}
      />
    </article>
  );
}

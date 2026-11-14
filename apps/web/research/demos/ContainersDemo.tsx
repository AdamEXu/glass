"use client";

import { Bookmark, Eraser, Heart, Highlighter, Moon, Pencil, Plus, Ruler, Share, Sparkles, Star, Sun } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useState } from "react";
import { GlassEffect, type GlassShape } from "@adamexu/glass";
import { type GlassAnimation, GlassEffectContainer, type GlassTransition } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import { startDrag } from "./drag";
import "./demo.css";

type Playground = "merge" | "morph" | "union" | "transitions" | "interactive";
type AnimationName = "default" | "smooth" | "snappy" | "bouncy" | "slow";

const PLAYGROUNDS: { value: Playground; label: string }[] = [
  { value: "merge", label: "Merge" },
  { value: "morph", label: "Morph" },
  { value: "union", label: "Union" },
  { value: "transitions", label: "Transitions" },
  { value: "interactive", label: "Press" },
];

const ANIMATIONS: { value: AnimationName; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "smooth", label: "Smooth" },
  { value: "snappy", label: "Snappy" },
  { value: "bouncy", label: "Bouncy" },
  { value: "slow", label: "Slow" },
];

const animationOf = (name: AnimationName): GlassAnimation => (name === "slow" ? { response: 1.6, dampingFraction: 0.8 } : name);

const ICON = { size: 24, strokeWidth: 2 } as const;

/** GlassEffectContainer playgrounds: merging, morphs by id, unions, transitions and interactive glass. */
export function ContainersDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "mosaic" });
  const [playground, setPlayground] = useState<Playground>("merge");
  const [animationName, setAnimationName] = useState<AnimationName>("default");
  const { scheme } = settings;
  const animation = animationOf(animationName);

  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main className="demo" data-scheme={scheme} style={{ colorScheme: scheme, position: "fixed", inset: 0, overflow: "hidden" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} />
        {playground === "merge" ? <Merge animation={animation} tabs={<Tabs value={playground} onChange={setPlayground} />} /> : null}
        {playground === "morph" ? <Morph animation={animation} tabs={<Tabs value={playground} onChange={setPlayground} />} /> : null}
        {playground === "union" ? <Union animation={animation} tabs={<Tabs value={playground} onChange={setPlayground} />} /> : null}
        {playground === "transitions" ? <Transitions animation={animation} tabs={<Tabs value={playground} onChange={setPlayground} />} /> : null}
        {playground === "interactive" ? <Interactive tabs={<Tabs value={playground} onChange={setPlayground} />} /> : null}
        <DemoPanel title="Containers" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Animation" value={animationName} options={ANIMATIONS} onChange={setAnimationName} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}

function Tabs({ value, onChange }: { value: Playground; onChange: (value: Playground) => void }) {
  return <Chips label="Playground" value={value} options={PLAYGROUNDS} onChange={onChange} />;
}

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="demo-dock__group" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A glass shape that is a button. */
function GlassButton({ label, onClick, ...glass }: { label: string; onClick: () => void } & Parameters<typeof GlassEffect>[0]) {
  return (
    <button type="button" aria-label={label} title={label} className="demo-glass-button" onClick={onClick}>
      <GlassEffect {...glass} />
    </button>
  );
}

type Blob = { id: string; shape: GlassShape; x: number; y: number; w: number; h: number; tint?: string; icon?: ReactNode; label?: string };

/** The shapes around the window's center (pt). They start clear of each other: the first merge is yours. */
const BLOBS: Blob[] = [
  { id: "sun", shape: { type: "circle" }, x: -300, y: -150, w: 120, h: 120, icon: <Sun {...ICON} /> },
  { id: "heart", shape: { type: "circle" }, x: -90, y: -180, w: 84, h: 84, tint: "#ff375f", icon: <Heart {...ICON} color="#fff" /> },
  { id: "card", shape: { type: "rect", cornerRadius: 34 }, x: 120, y: -150, w: 170, h: 170, icon: <Star {...ICON} /> },
  { id: "pill", shape: { type: "capsule" }, x: -240, y: 60, w: 230, h: 72, label: "Drag me" },
  { id: "moon", shape: { type: "circle" }, x: 60, y: 90, w: 64, h: 64, tint: "#5e5ce6", icon: <Moon {...ICON} color="#fff" /> },
];

function Merge({ animation, tabs }: { animation: GlassAnimation; tabs: ReactNode }) {
  const [blobs, setBlobs] = useState(BLOBS);
  const [dragging, setDragging] = useState(false);
  const [spacing, setSpacing] = useState(40);
  const [moved, setMoved] = useState(false);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const fit = () => setCenter({ x: Math.round(document.documentElement.clientWidth / 2), y: Math.round((document.documentElement.clientHeight - 56) / 2) });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const drag = (blob: Blob) => (event: PointerEvent) => {
    setDragging(true);
    startDrag(
      event,
      (dx, dy) => setBlobs((all) => all.map((b) => (b.id === blob.id ? { ...b, x: Math.round(blob.x + dx), y: Math.round(blob.y + dy) } : b))),
      () => {
        setDragging(false);
        // The hint fades when the drag ends: fading as it starts, it and the moving glass span the page, and Chrome's one
        // damage rect around them makes every filter on screen redraw for those 400 ms (the first drag's slow start).
        setMoved(true);
      },
    );
  };
  return (
    <>
      <p className="demo-caption demo-hint-float" data-hidden={moved}>
        Drag the glass into each other
      </p>
      {center ? (
        // A drag follows the finger at once; a spacing change or a reset animates.
        <GlassEffectContainer draggable spacing={spacing} animation={dragging ? null : animation} style={{ position: "fixed", inset: 0 }}>
          {blobs.map((blob) => (
            <div key={blob.id} className="demo-draggable" style={{ position: "absolute", left: center.x + blob.x, top: center.y + blob.y }} onPointerDown={drag(blob)}>
              <GlassEffect id={blob.id} shape={blob.shape} glass={{ tint: blob.tint, interactive: true }} width={blob.w} height={blob.h}>
                {blob.icon}
                {blob.label ? <span style={{ fontFamily: "Inter", fontSize: 17, fontWeight: 600 }}>{blob.label}</span> : null}
              </GlassEffect>
            </div>
          ))}
        </GlassEffectContainer>
      ) : null}
      <div className="demo-dock">
        {tabs}
        <label className="demo-dock__range">
          Spacing
          <input type="range" aria-label="Container spacing" min={0} max={120} value={spacing} onChange={(event) => setSpacing(Number(event.target.value))} />
          {spacing} pt
        </label>
        <div className="demo-dock__group">
          <button
            type="button"
            onClick={() => {
              setBlobs(BLOBS);
              setMoved(false);
            }}
          >
            Reset
          </button>
        </div>
      </div>
    </>
  );
}

const TOOLS = [
  { id: "pencil", label: "Pencil", icon: <Pencil {...ICON} /> },
  { id: "eraser", label: "Eraser", icon: <Eraser {...ICON} /> },
  { id: "highlighter", label: "Highlighter", icon: <Highlighter {...ICON} /> },
  { id: "ruler", label: "Ruler", icon: <Ruler {...ICON} /> },
];

type MorphKind = "tools" | "bar";

function Morph({ animation, tabs }: { animation: GlassAnimation; tabs: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const [kind, setKind] = useState<MorphKind>("tools");
  const [tool, setTool] = useState("pencil");
  const bar = kind === "bar";
  return (
    <>
      <div className="demo-stage">
        <p className="demo-caption">{bar ? "One id, a circle becoming a capsule. Tap it." : "Each tool has its own glassEffectID: they grow out of the button. Tap it."}</p>
        <GlassEffectContainer spacing={40} animation={animation} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, width: 520, height: 120 }}>
          {bar ? (
            <>
              <GlassEffect id="bar" shape={{ type: "capsule" }} glass={{ interactive: !expanded }} width={expanded ? 300 : 64} height={64}>
                {expanded ? (
                  <span style={{ display: "flex", gap: 22 }}>
                    {TOOLS.map((t) => (
                      <button key={t.id} type="button" aria-label={t.label} className="demo-glass-button" style={{ opacity: tool === t.id ? 1 : 0.55 }} onClick={() => setTool(t.id)}>
                        {t.icon}
                      </button>
                    ))}
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label="Expand"
                    className="demo-glass-button"
                    style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}
                    onClick={() => setExpanded(true)}
                  >
                    <Plus {...ICON} />
                  </button>
                )}
              </GlassEffect>
              {expanded ? (
                <GlassButton id="close" label="Collapse" onClick={() => setExpanded(false)} shape={{ type: "circle" }} glass={{ interactive: true }} width={64} height={64}>
                  <Plus {...ICON} style={{ transform: "rotate(45deg)" }} />
                </GlassButton>
              ) : null}
            </>
          ) : (
            <>
              {expanded
                ? TOOLS.map((t) => (
                    <GlassButton
                      key={t.id}
                      id={t.id}
                      label={t.label}
                      onClick={() => setTool(t.id)}
                      shape={{ type: "circle" }}
                      glass={{ interactive: true, tint: tool === t.id ? "#0a84ff" : undefined }}
                      width={56}
                      height={56}
                    >
                      <span style={{ display: "flex", color: tool === t.id ? "#fff" : undefined }}>{t.icon}</span>
                    </GlassButton>
                  ))
                : null}
              <GlassButton key="toggle" id="toggle" label={expanded ? "Collapse" : "Expand"} onClick={() => setExpanded(!expanded)} shape={{ type: "circle" }} glass={{ interactive: true }} width={64} height={64}>
                <Plus {...ICON} style={{ transform: `rotate(${expanded ? 45 : 0}deg)`, transition: "transform 0.35s cubic-bezier(.3,1.4,.5,1)" }} />
              </GlassButton>
            </>
          )}
        </GlassEffectContainer>
      </div>
      <div className="demo-dock">
        {tabs}
        <Chips
          label="Morph"
          value={kind}
          options={[
            { value: "tools", label: "Separate tools" },
            { value: "bar", label: "One bar" },
          ]}
          onChange={(next) => {
            setKind(next);
            setExpanded(false);
          }}
        />
      </div>
    </>
  );
}

const UNION_ITEMS = [
  { id: "u1", icon: <Heart {...ICON} /> },
  { id: "u2", icon: <Star {...ICON} /> },
  { id: "u3", icon: <Bookmark {...ICON} /> },
  { id: "u4", icon: <Share {...ICON} /> },
  { id: "u5", icon: <Pencil {...ICON} /> },
  { id: "u6", icon: <Sun {...ICON} /> },
];

type UnionMode = "none" | "pairs" | "halves" | "all";

const unionOf = (mode: UnionMode, index: number) => (mode === "none" ? undefined : mode === "all" ? "all" : mode === "halves" ? `h${index < 3 ? 0 : 1}` : `p${index >> 1}`);

function Union({ animation, tabs }: { animation: GlassAnimation; tabs: ReactNode }) {
  const [mode, setMode] = useState<UnionMode>("pairs");
  return (
    <>
      <div className="demo-stage">
        <p className="demo-caption">glassEffectUnion: one shape over all its members, however far apart.</p>
        <GlassEffectContainer spacing={8} animation={animation} style={{ display: "flex", flexWrap: "wrap", gap: 30, width: 520, justifyContent: "center" }}>
          {UNION_ITEMS.map((item, index) => (
            <GlassEffect key={item.id} id={item.id} union={unionOf(mode, index)} shape={{ type: "capsule" }} width={58} height={58}>
              {item.icon}
            </GlassEffect>
          ))}
        </GlassEffectContainer>
      </div>
      <div className="demo-dock">
        {tabs}
        <Chips
          label="Union"
          value={mode}
          options={[
            { value: "none", label: "None" },
            { value: "pairs", label: "Pairs" },
            { value: "halves", label: "Halves" },
            { value: "all", label: "All" },
          ]}
          onChange={setMode}
        />
      </div>
    </>
  );
}

const TRANSITIONS: { transition: GlassTransition; note: string }[] = [
  { transition: "matchedGeometry", note: "grows out of its neighbour" },
  { transition: "materialize", note: "fades in from 1.2×" },
  { transition: "identity", note: "appears at once" },
];

function Transitions({ animation, tabs }: { animation: GlassAnimation; tabs: ReactNode }) {
  const [shown, setShown] = useState(true);
  return (
    <>
      <div className="demo-stage">
        <div style={{ display: "grid", gap: 26 }}>
          {TRANSITIONS.map(({ transition, note }) => (
            <div key={transition} style={{ display: "grid", gridTemplateColumns: "210px 260px", alignItems: "center", gap: 18 }}>
              <span className="demo-caption demo-caption--square">
                <b>.{transition}</b>
                <br />
                {note}
              </span>
              <GlassEffectContainer spacing={24} animation={animation} style={{ display: "flex", alignItems: "center", gap: 10, height: 80 }}>
                <GlassEffect id="anchor" shape={{ type: "circle" }} width={64} height={64}>
                  <Star {...ICON} />
                </GlassEffect>
                {shown ? (
                  <GlassEffect id="extra" transition={transition} width={150} height={56}>
                    <span style={{ fontFamily: "Inter", fontSize: 17, fontWeight: 600 }}>Hello</span>
                  </GlassEffect>
                ) : null}
              </GlassEffectContainer>
            </div>
          ))}
        </div>
      </div>
      <div className="demo-dock">
        {tabs}
        <div className="demo-dock__group">
          <button type="button" onClick={() => setShown(!shown)}>
            {shown ? "Remove" : "Insert"}
          </button>
        </div>
      </div>
    </>
  );
}

function Interactive({ tabs }: { tabs: ReactNode }) {
  const [liked, setLiked] = useState(false);
  return (
    <>
      <div className="demo-stage">
        <p className="demo-caption">.interactive(): press and hold to swell and glow; in a container, it flows into its neighbours.</p>
        <GlassEffectContainer spacing={14} style={{ display: "flex", gap: 6 }}>
          {TOOLS.map((t) => (
            <GlassEffect key={t.id} id={t.id} shape={{ type: "circle" }} glass={{ interactive: true }} width={60} height={60}>
              {t.icon}
            </GlassEffect>
          ))}
        </GlassEffectContainer>
        <GlassEffectContainer spacing={20} style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <GlassButton id="like" label="Like" onClick={() => setLiked(!liked)} shape={{ type: "circle" }} glass={{ interactive: true, tint: liked ? "#ff375f" : undefined }} width={72} height={72}>
            <Heart {...ICON} fill={liked ? "#fff" : "none"} color={liked ? "#fff" : undefined} />
          </GlassButton>
          <GlassEffect id="wide" glass={{ interactive: true }} width={240} height={72}>
            <span style={{ fontFamily: "Inter", fontSize: 17, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles {...ICON} /> Press me
            </span>
          </GlassEffect>
        </GlassEffectContainer>
        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          <GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: 34 }} width={220} height={150}>
            <span style={{ fontFamily: "Inter", fontSize: 17, fontWeight: 600 }}>Standalone</span>
          </GlassEffect>
          <GlassEffect glass={{ interactive: true, variant: "clear" }} shape={{ type: "rect", cornerRadius: 34 }} width={220} height={150}>
            <span style={{ fontFamily: "Inter", fontSize: 17, fontWeight: 600 }}>Clear</span>
          </GlassEffect>
        </div>
      </div>
      <div className="demo-dock">{tabs}</div>
    </>
  );
}

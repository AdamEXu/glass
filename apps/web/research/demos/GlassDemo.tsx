"use client";

import { Plus, Trash2 } from "lucide-react";
import { type PointerEvent, useState } from "react";
import { GlassEffect, type GlassShape } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, Slider, Swatches, useDemoSettings } from "./Controls";
import { startDrag } from "./drag";
import "./demo.css";

type Kind = "capsule" | "circle" | "rect";

type Shape = {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  variant: "regular" | "clear";
  tint: string;
  interactive: boolean;
  label: string;
};

const MIN = 24;

const INITIAL: Shape[] = [
  { id: 1, kind: "capsule", x: 80, y: 190, width: 320, height: 64, radius: 24, variant: "regular", tint: "", interactive: true, label: "Liquid Glass" },
  { id: 2, kind: "circle", x: 460, y: 160, width: 128, height: 128, radius: 24, variant: "regular", tint: "", interactive: true, label: "" },
  { id: 3, kind: "rect", x: 120, y: 330, width: 260, height: 180, radius: 36, variant: "clear", tint: "", interactive: false, label: "Clear" },
  { id: 4, kind: "rect", x: 460, y: 360, width: 200, height: 120, radius: 20, variant: "regular", tint: "#0a84ff", interactive: true, label: "Tinted" },
];

const shapeOf = (s: Shape): GlassShape => (s.kind === "circle" ? { type: "circle" } : s.kind === "rect" ? { type: "rect", cornerRadius: s.radius } : { type: "capsule" });

/** Plain `.glassEffect(_:in:)` glass: drag shapes around, resize them from the corner handle, and restyle the selected one. */
export function GlassDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "type" });
  const [shapes, setShapes] = useState(INITIAL);
  const [selected, setSelected] = useState(1);
  const current = shapes.find((s) => s.id === selected);
  const update = (id: number, patch: Partial<Shape>) => setShapes((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const { scheme } = settings;

  const drag = (shape: Shape) => (event: PointerEvent) => {
    setSelected(shape.id);
    startDrag(event, (dx, dy) => update(shape.id, { x: Math.round(shape.x + dx), y: Math.round(shape.y + dy) }));
  };
  const resize = (shape: Shape) => (event: PointerEvent) => {
    setSelected(shape.id);
    startDrag(event, (dx, dy) => {
      if (shape.kind === "circle") {
        const side = Math.max(MIN, Math.round(shape.width + Math.max(dx, dy)));
        update(shape.id, { width: side, height: side });
      } else {
        update(shape.id, { width: Math.max(MIN, Math.round(shape.width + dx)), height: Math.max(MIN, Math.round(shape.height + dy)) });
      }
    });
  };
  const add = () => {
    const id = Math.max(0, ...shapes.map((s) => s.id)) + 1;
    setShapes([
      ...shapes,
      { id, kind: "capsule", x: 140 + (id % 5) * 30, y: 220 + (id % 5) * 30, width: 200, height: 56, radius: 20, variant: "regular", tint: "", interactive: true, label: "" },
    ]);
    setSelected(id);
  };
  const setKind = (kind: Kind) => {
    if (!current) return;
    const side = Math.min(current.width, current.height);
    update(current.id, kind === "circle" ? { kind, width: side, height: side } : { kind });
  };

  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main className="demo" data-scheme={scheme} style={{ colorScheme: scheme, position: "fixed", inset: 0, overflow: "hidden" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} />
        <header style={{ position: "absolute", left: 24, top: 24, pointerEvents: "none" }}>
          <div className="demo-title">
            <h1>Glass</h1>
            <p>Drag a shape to move it; drag its corner dot to resize. Interactive glass swells and glows under the finger.</p>
          </div>
        </header>
        {shapes.map((shape) => (
          <div
            key={shape.id}
            className="demo-draggable"
            style={{ position: "absolute", left: shape.x, top: shape.y, width: shape.width, height: shape.height }}
            onPointerDown={drag(shape)}
          >
            <GlassEffect
              glass={{ variant: shape.variant, tint: shape.tint || undefined, interactive: shape.interactive }}
              shape={shapeOf(shape)}
              width={shape.width}
              height={shape.height}
            >
              {shape.label ? <span style={{ fontSize: 17, fontWeight: 600, whiteSpace: "nowrap" }}>{shape.label}</span> : null}
            </GlassEffect>
            {shape.id === selected ? (
              <span
                aria-label="Resize"
                onPointerDown={resize(shape)}
                style={{
                  position: "absolute",
                  right: -7,
                  bottom: -7,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  background: "#fff",
                  boxShadow: "0 0 0 1px rgba(0,0,0,0.25), 0 2px 6px rgba(0,0,0,0.3)",
                  cursor: "nwse-resize",
                  touchAction: "none",
                }}
              />
            ) : null}
          </div>
        ))}
        <DemoPanel title="Glass" settings={settings} onChange={setSettings}>
          <div className="demo-segmented" style={{ marginTop: 4 }}>
            <button type="button" onClick={add}>
              <Plus size={12} strokeWidth={2.5} style={{ verticalAlign: -1 }} /> Add shape
            </button>
            <button type="button" disabled={!current} onClick={() => current && setShapes(shapes.filter((s) => s.id !== current.id))}>
              <Trash2 size={12} strokeWidth={2.5} style={{ verticalAlign: -1 }} /> Remove
            </button>
          </div>
          {current ? (
            <>
              <span className="demo-hint">
                Selected: {current.kind}, {current.width} × {current.height}
              </span>
              <Segmented
                label="Shape"
                value={current.kind}
                options={[
                  { value: "capsule", label: "Capsule" },
                  { value: "circle", label: "Circle" },
                  { value: "rect", label: "Rect" },
                ]}
                onChange={setKind}
              />
              {current.kind === "rect" ? (
                <Slider
                  label="Corner radius"
                  value={current.radius}
                  min={0}
                  max={Math.floor(Math.min(current.width, current.height) / 2)}
                  step={1}
                  format={(v) => `${v} pt`}
                  onChange={(radius) => update(current.id, { radius })}
                />
              ) : null}
              <Segmented
                label="Variant"
                value={current.variant}
                options={[
                  { value: "regular", label: "Regular" },
                  { value: "clear", label: "Clear" },
                ]}
                onChange={(variant) => update(current.id, { variant })}
              />
              <Swatches label="Tint" value={current.tint} onChange={(tint) => update(current.id, { tint })} />
              <Segmented
                label="Interactive"
                value={current.interactive ? "on" : "off"}
                options={[
                  { value: "off", label: "Off" },
                  { value: "on", label: "On" },
                ]}
                onChange={(v) => update(current.id, { interactive: v === "on" })}
              />
            </>
          ) : (
            <span className="demo-hint">Add a shape, or select one by dragging it.</span>
          )}
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}

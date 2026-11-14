"use client";

import { GlassEffect, GlassProvider, type GlassShape, SegmentedPicker, Slider, Toggle } from "@adamexu/glass";
import { useRef, useState } from "react";
import { useTheme } from "./theme";
import { CodeBlock } from "./ui/CodeBlock";

type Shape = "capsule" | "circle" | "rect";
type Backdrop = "type" | "stripes" | "shapes";

const TINTS = [
  { value: "", label: "None" },
  { value: "#ff5a1f", label: "Orange" },
  { value: "#2b55ff", label: "Blue" },
  { value: "#18b56b", label: "Green" },
  { value: "#ffcf33", label: "Yellow" },
  { value: "#121211", label: "Ink" },
];

function Row({ label, children, value }: { label: string; children: React.ReactNode; value?: string }) {
  return (
    <div className="pg-row">
      <div className="pg-row__head">
        <span>{label}</span>
        {value ? <output className="mono">{value}</output> : null}
      </div>
      {children}
    </div>
  );
}

export function Playground() {
  const { scheme: pageScheme } = useTheme();
  const [scheme, setScheme] = useState<"light" | "dark" | null>(null);
  const [variant, setVariant] = useState<"regular" | "clear">("regular");
  const [shape, setShape] = useState<Shape>("capsule");
  const [radius, setRadius] = useState(28);
  const [width, setWidth] = useState(280);
  const [height, setHeight] = useState(112);
  const [tint, setTint] = useState("");
  const [tintAmount, setTintAmount] = useState(0.5);
  const [tintReadout, setTintReadout] = useState(0.5);
  const editingTint = useRef(false);
  const tintReadoutRef = useRef(0.5);
  const [interactive, setInteractive] = useState(true);
  const [backdrop, setBackdrop] = useState<Backdrop>("type");
  const stageScheme = scheme ?? pageScheme;
  const w = Math.round(width);
  const h = shape === "circle" ? w : Math.round(height);
  const r = Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2));
  const amount = Math.round(tintAmount * 100) / 100;
  const glassShape: GlassShape = shape === "circle" ? { type: "circle" } : shape === "rect" ? { type: "rect", cornerRadius: r } : { type: "capsule" };

  const glass = [variant === "clear" ? 'variant: "clear"' : "", tint ? `tint: "${tint}"` : "", interactive ? "interactive: true" : ""].filter(Boolean).join(", ");
  const attrs = [
    glass ? ` glass={{ ${glass} }}` : "",
    shape === "circle" ? ' shape={{ type: "circle" }}' : shape === "rect" ? ` shape={{ type: "rect", cornerRadius: ${r} }}` : "",
    ` width={${w}}`,
    ` height={${h}}`,
  ].join("");
  const provider = [stageScheme === "dark" ? ' scheme="dark"' : "", amount !== 0.5 ? ` tintAmount={${amount}}` : ""].join("");
  const element = `<GlassEffect${attrs} />`;
  const code = provider ? `<GlassProvider${provider}>\n  ${element}\n</GlassProvider>` : element;

  return (
    <div className="pg">
      <div className={`pg-stage pg-stage--${backdrop}`} data-scheme={stageScheme}>
        <div className="pg-stage__art" aria-hidden="true">
          {backdrop === "type" ? (
            <span className="pg-stage__type">
              Glass
              <br />
              for React
            </span>
          ) : null}
          {backdrop === "shapes" ? (
            <>
              <span className="pg-stage__disc" />
              <span className="pg-stage__block" />
            </>
          ) : null}
        </div>
        <GlassProvider scheme={stageScheme} tintAmount={amount}>
          <GlassEffect
            className="pg-stage__glass"
            glass={{ variant, tint: tint || undefined, interactive }}
            shape={glassShape}
            width={w}
            height={h}
          />
        </GlassProvider>
      </div>

      <div className="pg-panel">
        <Row label="Appearance">
          <SegmentedPicker
            aria-label="Appearance"
            segments={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            selection={stageScheme}
            onChange={setScheme}
          />
        </Row>
        <Row label="Variant">
          <SegmentedPicker
            aria-label="Variant"
            segments={[
              { value: "regular", label: "Regular" },
              { value: "clear", label: "Clear" },
            ]}
            selection={variant}
            onChange={setVariant}
          />
        </Row>
        <Row label="Shape">
          <SegmentedPicker
            aria-label="Shape"
            segments={[
              { value: "capsule", label: "Capsule" },
              { value: "circle", label: "Circle" },
              { value: "rect", label: "Rect" },
            ]}
            selection={shape}
            onChange={setShape}
          />
        </Row>
        <Row label={shape === "circle" ? "Diameter" : "Width"} value={`${w}`}>
          <Slider aria-label="Width" in={[40, 400]} value={width} onChange={setWidth} />
        </Row>
        {shape === "circle" ? null : (
          <Row label="Height" value={`${h}`}>
            <Slider aria-label="Height" in={[40, 200]} value={height} onChange={setHeight} />
          </Row>
        )}
        {shape === "rect" ? (
          <Row label="Corner radius" value={`${r}`}>
            <Slider aria-label="Corner radius" in={[0, 100]} value={radius} onChange={setRadius} />
          </Row>
        ) : null}
        <Row label="Tint amount" value={`${Math.round(tintReadout * 100)}%`}>
          <Slider
            aria-label="Tint amount"
            value={tintReadout}
            onChange={(value) => {
              setTintReadout(value);
              tintReadoutRef.current = value;
              if (!editingTint.current) setTintAmount(value);
            }}
            onEditingChanged={(editing) => {
              editingTint.current = editing;
              if (!editing) setTintAmount(tintReadoutRef.current);
            }}
          />
        </Row>
        <Row label="Tint colour">
          <div className="pg-swatches" role="radiogroup" aria-label="Tint colour">
            {TINTS.map((t) => (
              <button
                key={t.label}
                type="button"
                role="radio"
                aria-checked={tint === t.value}
                aria-label={t.label}
                className="pg-swatch"
                style={{ background: t.value || undefined }}
                onClick={() => setTint(t.value)}
              />
            ))}
          </div>
        </Row>
        <Row label="Backdrop">
          <SegmentedPicker
            aria-label="Backdrop"
            segments={[
              { value: "type", label: "Type" },
              { value: "stripes", label: "Stripes" },
              { value: "shapes", label: "Shapes" },
            ]}
            selection={backdrop}
            onChange={setBackdrop}
          />
        </Row>
        <div className="pg-row pg-row--inline">
          <Toggle isOn={interactive} onChange={setInteractive}>
            Interactive
          </Toggle>
        </div>
      </div>

      <div className="pg-code">
        <CodeBlock label="jsx" code={code} />
      </div>
    </div>
  );
}

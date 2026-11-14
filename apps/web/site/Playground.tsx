"use client";

import { Glass, GlassProvider, GlassSurface, SegmentedControl, Slider, Switch } from "@adamexu/glass";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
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
  const [interactive, setInteractive] = useState(true);
  const [backdrop, setBackdrop] = useState<Backdrop>("type");
  const stageScheme = scheme ?? pageScheme;
  const w = Math.round(width);
  const h = shape === "circle" ? w : Math.round(height);
  const r = Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2));

  const attrs = [
    variant === "clear" ? ' variant="clear"' : "",
    tint ? ` tint="${tint}"` : "",
    interactive ? " interactive" : "",
    shape === "circle" ? ' shape="circle"' : shape === "rect" ? ` shape={{ radius: ${r} }}` : "",
    ` width={${w}}`,
    ` height={${h}}`,
  ].join("");
  const provider = [stageScheme === "dark" ? ' scheme="dark"' : "", tintAmount !== 0.5 ? ` tintAmount={${Number(tintAmount.toFixed(2))}}` : ""].join("");
  const code = `<GlassProvider${provider}>\n  <Glass${attrs} />\n</GlassProvider>`;

  return (
    <div className="pg">
      <GlassSurface rigid className={`pg-stage pg-stage--${backdrop}`} data-scheme={stageScheme}>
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
        <GlassProvider scheme={stageScheme} tintAmount={tintAmount}>
          <Glass
            className="pg-stage__glass"
            variant={variant}
            tint={tint || undefined}
            interactive={interactive}
            shape={shape === "rect" ? { radius: r } : shape}
            style={{ width: w, height: h }}
          />
        </GlassProvider>
      </GlassSurface>

      <div className="pg-panel">
        <Row label="Appearance">
          <SegmentedControl
            aria-label="Appearance"
            items={[
              { value: "light", label: "Light", icon: <Sun size={15} strokeWidth={2.25} /> },
              { value: "dark", label: "Dark", icon: <Moon size={15} strokeWidth={2.25} /> },
            ]}
            value={stageScheme}
            onValueChange={setScheme}
          />
        </Row>
        <Row label="Variant">
          <SegmentedControl
            aria-label="Variant"
            items={[
              { value: "regular", label: "Regular" },
              { value: "clear", label: "Clear" },
            ]}
            value={variant}
            onValueChange={setVariant}
          />
        </Row>
        <Row label="Shape">
          <SegmentedControl
            aria-label="Shape"
            items={[
              { value: "capsule", label: "Capsule" },
              { value: "circle", label: "Circle" },
              { value: "rect", label: "Rounded" },
            ]}
            value={shape}
            onValueChange={setShape}
          />
        </Row>
        <Row label={shape === "circle" ? "Diameter" : "Width"} value={`${w}`}>
          <Slider aria-label="Width" min={40} max={400} value={width} onValueChange={setWidth} />
        </Row>
        {shape === "circle" ? null : (
          <Row label="Height" value={`${h}`}>
            <Slider aria-label="Height" min={40} max={200} value={height} onValueChange={setHeight} />
          </Row>
        )}
        {shape === "rect" ? (
          <Row label="Corner radius" value={`${r}`}>
            <Slider aria-label="Corner radius" min={0} max={100} value={radius} onValueChange={setRadius} />
          </Row>
        ) : null}
        <Row label="Tint amount" value={`${Math.round(tintReadout * 100)}%`}>
          <Slider aria-label="Tint amount" defaultValue={0.5} onValueChange={setTintReadout} onValueCommit={setTintAmount} />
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
          <SegmentedControl
            aria-label="Backdrop"
            items={[
              { value: "type", label: "Type" },
              { value: "stripes", label: "Stripes" },
              { value: "shapes", label: "Shapes" },
            ]}
            value={backdrop}
            onValueChange={setBackdrop}
          />
        </Row>
        <div className="pg-row pg-row--inline">
          <Switch checked={interactive} onCheckedChange={setInteractive}>
            Interactive
          </Switch>
        </div>
      </div>

      <div className="pg-code">
        <CodeBlock label="jsx" code={code} />
      </div>
    </div>
  );
}

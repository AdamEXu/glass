"use client";

import { Check, Download, Heart, Plus, Send, Share, Star, Trash2, X } from "lucide-react";
import { Children, type ReactNode, useRef, useState } from "react";
import { Button, type BorderShape, type ButtonStyleName, type ControlSize } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { BakeProvider, useBakeRoot } from "@adamexu/glass";
import { GlassGroup } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, useDemoSettings } from "./Controls";
import "./demo.css";

/**
 * Glass buttons stand at least this far apart (pt): each one's filter reaches
 * 40 pt past its edge (GlassEffect's MARGIN), and glass whose filters overlap
 * re-filters together, so a press on one redraws its neighbours too (ten
 * crowded buttons: ~40 ms a frame; spaced out: one 120 Hz frame). 80, plus
 * room for a pressed button's swell and its stretch toward the finger.
 */
const GLASS_GAP = 100;

// Two rows of flat styles between rows of glass ones, so rows can sit closer than GLASS_GAP.
const STYLES: ButtonStyleName[] = ["glass", "plain", "bordered", "glassProminent", "borderedProminent", "borderless"];
const SIZES: ControlSize[] = ["mini", "small", "regular", "large", "extraLarge"];
const SIZE_STYLES: ButtonStyleName[] = ["glass", "bordered", "glassProminent"];
const SHAPES: { shape: BorderShape; label: string }[] = [
  { shape: "automatic", label: "automatic" },
  { shape: "capsule", label: "capsule" },
  { shape: "roundedRectangle", label: "rounded" },
  { shape: { roundedRectangle: 16 }, label: "radius 16" },
  { shape: "circle", label: "circle" },
];
const SHAPE_STYLES: ButtonStyleName[] = ["glass", "borderedProminent", "glassProminent"];
const ROLE_STYLES: ButtonStyleName[] = ["glass", "bordered", "borderless", "glassProminent", "borderedProminent"];
const TINT_STYLES: ButtonStyleName[] = ["glass", "bordered", "plain", "glassProminent", "borderedProminent"];
const TINTED: { tint: string; label: string }[] = [
  { tint: "#30d158", label: "Green" },
  { tint: "#ff9f0a", label: "Orange" },
  { tint: "#ff375f", label: "Pink" },
  { tint: "#bf5af2", label: "Purple" },
  { tint: "#64d2ff", label: "Cyan" },
];

const NOTES = {
  styles: ".buttonStyle(_:): a title, an icon and title, an icon in a circle, an icon only, and disabled",
  sizes: ".controlSize(_:) from mini to extraLarge",
  shapes: ".buttonBorderShape(_:) at the large size",
  roles: "Button(role:): destructive, cancel, close and confirm",
  tints: ".tint(_:)",
  clear: ".buttonStyle(.glass(.clear)): clearer glass, for over photos and video",
};

/**
 * Every button the library draws, on a page that scrolls with its backdrop. One GlassGroup holds all the glass: scrolling, a
 * filter per glass on screen would be over a thousand render passes a frame, and 120 Hz has room for about 140.
 */
export function ButtonsDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "sunset" });
  const [taps, setTaps] = useState(0);
  const [lastTap, setLastTap] = useState("");
  const tap = (name: string) => () => {
    setTaps((n) => n + 1);
    setLastTap(name);
  };
  const { scheme } = settings;
  const root = useRef<HTMLElement>(null);
  // The page scrolls with its backdrop, so its glass can be drawn once (engine/bake.ts); the group is for where that's off.
  const bake = useBakeRoot(root, { rigid: true });

  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <BakeProvider value={bake}>
      <main ref={root} className="demo" data-scheme={scheme} style={{ colorScheme: scheme, isolation: "isolate" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} scrolls />
        <div style={{ padding: "24px 272px 80px 24px" }}>
          <header style={{ display: "grid", justifyItems: "start", gap: 12, marginBottom: 28 }}>
            <div className="demo-title">
              <h1>Buttons</h1>
              <p>
                SwiftUI&apos;s Button in every system style, size, shape and role. Press and hold the glass ones, and drag off them, to feel the glow and stretch.
              </p>
            </div>
          </header>
          <GlassGroup>
          <Section title="Styles" note={NOTES.styles}>
            <Grid columns={5}>
              {STYLES.map((style) => (
                <Row key={style} label={`.${style}`}>
                  <Button buttonStyle={style} onClick={tap(style)}>
                    Button
                  </Button>
                  <Button buttonStyle={style} icon={Heart} onClick={tap(`${style} icon`)}>
                    Favorite
                  </Button>
                  <Button buttonStyle={style} icon={Plus} borderShape="circle" labelStyle="iconOnly" onClick={tap(`${style} circle`)}>
                    Add
                  </Button>
                  <Button buttonStyle={style} icon={Share} labelStyle="iconOnly" onClick={tap(`${style} icon only`)}>
                    Share
                  </Button>
                  <Button buttonStyle={style} disabled>
                    Disabled
                  </Button>
                </Row>
              ))}
            </Grid>
          </Section>

          <Section title="Sizes" note={NOTES.sizes}>
            <Grid columns={5}>
              {SIZE_STYLES.map((style) => (
                <Row key={style} label={`.${style}`}>
                  {SIZES.map((size) => (
                    <Button key={size} buttonStyle={style} controlSize={size} onClick={tap(`${style} ${size}`)}>
                      {size}
                    </Button>
                  ))}
                </Row>
              ))}
            </Grid>
          </Section>

          <Section title="Shapes" note={NOTES.shapes}>
            <Grid columns={5}>
              {SHAPE_STYLES.map((style) => (
                <Row key={style} label={`.${style}`}>
                  {SHAPES.map(({ shape, label }) => (
                    <Button
                      key={label}
                      buttonStyle={style}
                      borderShape={shape}
                      controlSize="large"
                      icon={shape === "circle" ? Star : undefined}
                      labelStyle={shape === "circle" ? "iconOnly" : "automatic"}
                      onClick={tap(`${style} ${label}`)}
                    >
                      {shape === "circle" ? "Star" : label}
                    </Button>
                  ))}
                </Row>
              ))}
            </Grid>
          </Section>

          <Section title="Roles" note={NOTES.roles}>
            <Grid columns={4}>
              {ROLE_STYLES.map((style) => (
                <Row key={style} label={`.${style}`}>
                  <Button buttonStyle={style} role="destructive" icon={Trash2} onClick={tap(`${style} destructive`)}>
                    Delete
                  </Button>
                  <Button buttonStyle={style} role="cancel" onClick={tap(`${style} cancel`)}>
                    Cancel
                  </Button>
                  <Button buttonStyle={style} role="close" icon={X} borderShape="circle" labelStyle="iconOnly" onClick={tap(`${style} close`)}>
                    Close
                  </Button>
                  <Button buttonStyle={style} role="confirm" icon={Check} borderShape="circle" labelStyle="iconOnly" onClick={tap(`${style} confirm`)}>
                    Done
                  </Button>
                </Row>
              ))}
            </Grid>
          </Section>

          <Section title="Tints" note={NOTES.tints}>
            <Grid columns={5}>
              {TINT_STYLES.map((style) => (
                <Row key={style} label={`.${style}`}>
                  {TINTED.map(({ tint, label }) => (
                    <Button key={label} buttonStyle={style} tint={tint} onClick={tap(`${style} ${label}`)}>
                      {label}
                    </Button>
                  ))}
                </Row>
              ))}
            </Grid>
          </Section>

          {/* Glass in every row: rows GLASS_GAP apart. */}
          <Section title="Clear" note={NOTES.clear}>
            <Grid columns={3} rowGap={GLASS_GAP}>
              <Row label=".glass(.clear)">
                <Button buttonStyle="glass" glass="clear" onClick={tap("clear")}>
                  Button
                </Button>
                <Button buttonStyle="glass" glass="clear" icon={Send} onClick={tap("clear icon")}>
                  Send
                </Button>
                <Button buttonStyle="glass" glass="clear" icon={Heart} borderShape="circle" labelStyle="iconOnly" onClick={tap("clear circle")}>
                  Like
                </Button>
              </Row>
              <Row label="sizes, tint">
                <Button buttonStyle="glass" glass="clear" controlSize="extraLarge" onClick={tap("clear extraLarge")}>
                  Extra large
                </Button>
                <Button buttonStyle="glass" glass="clear" tint="#0a84ff" onClick={tap("clear tinted")}>
                  Tinted
                </Button>
                <Button buttonStyle="glass" glass="clear" icon={Download} borderShape="circle" labelStyle="iconOnly" controlSize="large" onClick={tap("clear large circle")}>
                  Download
                </Button>
              </Row>
              <Row label="disabled">
                <Button buttonStyle="glass" glass="clear" disabled>
                  Disabled
                </Button>
              </Row>
            </Grid>
          </Section>
          </GlassGroup>
        </div>
        <DemoPanel title="Buttons" settings={settings} onChange={setSettings}>
          <p className="demo-hint" aria-live="polite">
            {taps ? `${taps} tap${taps === 1 ? "" : "s"} — last: ${lastTap}` : "Tap any button."}
          </p>
        </DemoPanel>
      </main>
      </BakeProvider>
    </GlassProvider>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 64 }}>
      <h2 className="demo-label" style={{ textTransform: "none", fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
        {title}
      </h2>
      <p className="demo-label" style={{ textTransform: "none", fontWeight: 500, marginBottom: 20 }}>
        {note}
      </p>
      {children}
    </section>
  );
}

/** Rows of buttons in aligned columns, GLASS_GAP apart; each row a label and its buttons. */
function Grid({ columns, rowGap = 26, children }: { columns: number; rowGap?: number; children: ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: `144px repeat(${columns}, max-content)`, alignItems: "center", rowGap }}>{children}</div>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "contents" }}>
      <span className="demo-label" style={{ justifySelf: "start", textTransform: "none", fontFamily: "ui-monospace, monospace" }}>
        {label}
      </span>
      {Children.map(children, (child, index) => (
        <div style={{ display: "flex", paddingLeft: index ? GLASS_GAP : 0 }}>{child}</div>
      ))}
    </div>
  );
}

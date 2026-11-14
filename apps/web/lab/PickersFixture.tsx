"use client";

import { ColorPicker, DatePicker, GlassProvider, NavigationPage, NavigationStack, WheelPicker } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";

/** The research pickers fixture's scene (PickersFixture.swift's JSON), from `?scene=` or `window.__setPickersScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; disabled?: number; tint?: string; hidden?: number; style?: string; components?: string; date?: string; min?: string; max?: string; color?: string; opacity?: number; options?: string[]; selection?: string };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type PickersScene = { scheme?: "light" | "dark"; device?: "phone" | "padFull"; container?: string; title?: string; tint?: string; locale?: string; today?: string; sections?: SectionSpec[] };

/**
 * Research wraps rows in its NavigationStack + Form. Form isn't ported yet, so its row is drawn here from research's list
 * metrics: grouped page, cards 16 (iPad 20) in, rows 15 + content + 15 (at least 52), text 20 in, corners 26, separators
 * under every row but the last, 35 between sections, the first section where the page's content starts.
 */
const FORM = {
  phone: { margin: 16, line: "20.667px", nudge: -0.33 },
  padFull: { margin: 20, line: "21px", nudge: 0 },
};
const COLORS = {
  light: { page: "rgb(242, 242, 247)", card: "rgb(255, 255, 255)", separator: "rgba(60, 60, 67, 0.12)" },
  dark: { page: "rgb(0, 0, 0)", card: "rgb(28, 28, 30)", separator: "rgba(84, 84, 88, 0.5)" },
};

const RealDate = Date;
/** "Today" for the calendar's highlight: the lab poses the clock at noon of that day, as research's fixture passes `now`. */
function poseToday(today: string | undefined) {
  if (!today) {
    globalThis.Date = RealDate;
    return;
  }
  const fixed = new RealDate(`${today}T12:00:00`).getTime();
  class PosedDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [number]));
      else super(fixed);
    }
    static now() {
      return fixed;
    }
  }
  globalThis.Date = PosedDate as DateConstructor;
}

const log = (id: string, what: string) => {
  const w = window as unknown as { __pickersLog?: [number, string, string][] };
  (w.__pickersLog ??= []).push([performance.now(), id, what]);
};
const parse = (s?: string) => (s ? new RealDate(s) : undefined);
const COMPONENTS = { both: "dateAndTime", date: "date", time: "hourAndMinute" } as const;
const VARIANT = { automatic: "compact", compact: "compact", graphical: "graphical", wheel: "wheel" } as const;

function rowOf(r: RowSpec, key: string, scene: PickersScene): ReactNode {
  if (r.kind === "color") {
    return <ColorPicker defaultValue={r.color} supportsOpacity={r.opacity !== 0} disabled={!!r.disabled} labelHidden={!!r.hidden} onValueChange={(c) => log(key, c)} label={r.title} />;
  }
  if (r.kind === "picker") {
    const options = (r.options ?? ["Vanilla", "Chocolate", "Strawberry"]).map((o) => ({ value: o, label: o }));
    if (r.style !== "wheel") return <span>{r.title}</span>;
    return <WheelPicker options={options} defaultValue={r.selection} disabled={!!r.disabled} aria-label={r.title} onValueChange={(v) => log(key, v)} />;
  }
  return (
    <DatePicker
      defaultValue={parse(r.date)}
      components={COMPONENTS[(r.components ?? "both") as keyof typeof COMPONENTS]}
      variant={VARIANT[(r.style ?? "automatic") as keyof typeof VARIANT]}
      min={parse(r.min)}
      max={parse(r.max)}
      disabled={!!r.disabled}
      labelHidden={!!r.hidden}
      locale={scene.locale ?? "en-US"}
      tint={r.tint ?? scene.tint}
      onValueChange={(d) => log(key, d.toISOString())}
      label={r.title}
    />
  );
}

function Form({ scene }: { scene: PickersScene }) {
  const device = scene.device === "padFull" ? "padFull" : "phone";
  const f = FORM[device];
  const c = COLORS[scene.scheme ?? "light"];
  const sections = scene.sections ?? [];
  const row = (first: boolean, last: boolean): CSSProperties => ({
    position: "relative",
    display: "flex",
    alignItems: "center",
    boxSizing: "border-box",
    minHeight: 52,
    padding: "15px 20px",
    background: c.card,
    borderTopLeftRadius: first ? 26 : 0,
    borderTopRightRadius: first ? 26 : 0,
    borderBottomLeftRadius: last ? 26 : 0,
    borderBottomRightRadius: last ? 26 : 0,
  });
  return (
    <div data-lab-form="" style={{ ["--glass-row-line" as string]: f.line, ["--glass-row-background" as string]: c.card, fontFamily: "Inter, sans-serif" }}>
      {sections.map((s, i) => (
        <section key={i}>
          {i > 0 ? <span style={{ display: "block", height: 17.67 }} /> : null}
          {i > 0 ? <span style={{ display: "block", height: 17.33 }} /> : null}
          <div role="list" style={{ margin: `0 ${f.margin}px` }}>
            {(s.rows ?? []).map((r, k, all) => (
              <div key={r.id ?? k} role="listitem" data-lab-row={r.id ?? `s${i}r${k}`} style={{ position: "relative" }}>
                <div data-lab-slide="" style={row(k === 0, k === all.length - 1)}>
                  <div data-lab-content="" style={{ position: "relative", flex: "1 1 auto", minWidth: 0 }}>
                    {rowOf(r, r.id ?? `s${i}r${k}`, scene)}
                  </div>
                </div>
                {k < all.length - 1 ? <span style={{ position: "absolute", left: 20, right: 20, bottom: f.nudge, height: 1, background: c.separator }} /> : null}
              </div>
            ))}
          </div>
        </section>
      ))}
      <span style={{ display: "block", height: 20 }} />
    </div>
  );
}

export function PickersFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<PickersScene>(() => {
    const next = JSON.parse(params.get("scene") ?? '{"title":"Pickers","sections":[]}') as PickersScene;
    poseToday(next.today);
    return next;
  });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__setPickersScene = (next: PickersScene) => {
      poseToday(next.today);
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const device = scene.device === "padFull" ? "pad" : "phone";
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme} idiom={device} fallback={fallbackMode()}>
        <NavigationStack key={version}>
          <NavigationPage title={scene.title ?? "Pickers"} background={COLORS[scheme].page}>
            <Form scene={scene} />
          </NavigationPage>
        </NavigationStack>
      </GlassProvider>
    </main>
  );
}

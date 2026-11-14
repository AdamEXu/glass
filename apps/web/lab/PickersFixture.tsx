"use client";

import { ColorPicker, DatePicker, Form, GlassProvider, List, NavigationPage, NavigationPicker, NavigationStack, Section, Text, WheelPicker } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";

/** The research pickers fixture's scene (PickersFixture.swift's JSON), from `?scene=` or `window.__setPickersScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; disabled?: number; tint?: string; hidden?: number; style?: string; components?: string; date?: string; min?: string; max?: string; color?: string; opacity?: number; options?: string[]; selection?: string };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type PickersScene = { scheme?: "light" | "dark"; device?: "phone" | "padFull"; container?: string; title?: string; tint?: string; locale?: string; today?: string; sections?: SectionSpec[] };

const PAGE = { light: "rgb(242, 242, 247)", dark: "rgb(0, 0, 0)" };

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
    return (
      <ColorPicker key={key} defaultValue={r.color} supportsOpacity={r.opacity !== 0} disabled={!!r.disabled} labelHidden={!!r.hidden} onValueChange={(c) => log(key, c)}>
        <Text>{r.title}</Text>
      </ColorPicker>
    );
  }
  if (r.kind === "picker") {
    const options = (r.options ?? ["Vanilla", "Chocolate", "Strawberry"]).map((o) => ({ value: o, label: o }));
    if (r.style === "wheel") return <WheelPicker key={key} options={options} defaultValue={r.selection} disabled={!!r.disabled} aria-label={r.title} onValueChange={(v) => log(key, v)} />;
    if (r.style === "navigationLink") return <NavigationPicker key={key} label={<Text>{r.title}</Text>} title={r.title} options={options} defaultValue={r.selection} disabled={!!r.disabled} onValueChange={(v) => log(key, v)} />;
    return <Text key={key}>{`${r.title} (${r.style ?? "automatic"} style: not in this lab)`}</Text>;
  }
  return (
    <DatePicker
      key={key}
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
    >
      <Text>{r.title}</Text>
    </DatePicker>
  );
}

function Body({ scene }: { scene: PickersScene }) {
  const sections = (scene.sections ?? []).map((s, i) => (
    <Section key={i} header={s.header} footer={s.footer}>
      {(s.rows ?? []).map((r, k) => rowOf(r, r.id ?? `s${i}r${k}`, scene))}
    </Section>
  ));
  if (scene.container === "list") return <List>{sections}</List>;
  return <Form>{sections}</Form>;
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
          <NavigationPage title={scene.title ?? "Pickers"} background={PAGE[scheme]}>
            <Body key={version} scene={scene} />
          </NavigationPage>
        </NavigationStack>
      </GlassProvider>
    </main>
  );
}

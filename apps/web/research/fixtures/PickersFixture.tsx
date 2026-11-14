"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Form, List, Section, Text } from "@adamexu/glass";
import { duoMetrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack } from "@adamexu/glass";
import { ColorPicker } from "@adamexu/glass";
import { DatePicker } from "@adamexu/glass";
import { Picker, pickerDestination } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";

/** Web side of GlassDemo's pickers fixture (PickersFixture.swift): the same JSON scene, from `?scene=` or `window.__setPickersScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; disabled?: number; tint?: string; hidden?: number; style?: string; components?: string; date?: string; min?: string; max?: string; color?: string; opacity?: number; options?: string[]; selection?: string };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type PickersSceneSpec = { scheme?: "light" | "dark"; device?: "phone" | "padFull" | "duoOuter" | "duoLandscape"; container?: string; title?: string; nav?: number; tint?: string; locale?: string; today?: string; firstLayout?: number; sections?: SectionSpec[] };

const METRICS = { phone: PHONE, padFull: padMetrics(true), duoOuter: duoMetrics("outer"), duoLandscape: duoMetrics("innerLandscape") };
const IDIOM = { phone: "phone", padFull: "pad", duoOuter: "duoOuter", duoLandscape: "duoInner" } as const;

declare global {
  interface Window {
    __setPickersScene?: (scene: PickersSceneSpec) => void;
    __pickersLog?: [number, string, string][];
  }
}

const log = (id: string, what: string) => (window.__pickersLog ??= []).push([performance.now(), id, what]);
const parse = (s?: string) => (s ? new Date(s) : undefined);
const COMPONENTS = { both: "dateAndTime", date: "date", time: "hourAndMinute" } as const;

function rowOf(r: RowSpec, key: string, scene: PickersSceneSpec) {
  const today = scene.today ? new Date(`${scene.today}T12:00:00`) : undefined;
  if (r.kind === "color") {
    return <ColorPicker key={key} defaultSelection={r.color} supportsOpacity={r.opacity !== 0} disabled={!!r.disabled} labelsHidden={!!r.hidden} onChange={(c) => log(key, c)}><Text>{r.title}</Text></ColorPicker>;
  }
  if (r.kind === "picker") {
    return <Picker key={key} title={r.title ?? ""} options={r.options ?? ["Vanilla", "Chocolate", "Strawberry"]} defaultSelection={r.selection} pickerStyle={(r.style ?? "automatic") as never} disabled={!!r.disabled} tint={r.tint} onChange={(v) => log(key, v)} />;
  }
  const min = parse(r.min);
  const max = parse(r.max);
  return <DatePicker key={key} defaultSelection={parse(r.date)} displayedComponents={COMPONENTS[(r.components ?? "both") as keyof typeof COMPONENTS]} datePickerStyle={(r.style ?? "automatic") as never} in={min || max ? { min, max } : undefined} disabled={!!r.disabled} labelsHidden={!!r.hidden} locale={scene.locale ?? "en-US"} now={today} firstLayout={!!scene.firstLayout} tint={r.tint ?? scene.tint} onChange={(d) => log(key, d.toISOString())}><Text>{r.title}</Text></DatePicker>;
}

function Body({ scene }: { scene: PickersSceneSpec }) {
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
  const [scene, setScene] = useState<PickersSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"title":"Pickers","sections":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setPickersScene = (next) => {
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const device = scene.device ?? "phone";
  const root = useMemo(() => (
    <NavigationPage title={scene.title ?? "Pickers"}>
      <Body key={version} scene={scene} />
    </NavigationPage>
  ), [scene, version]);
  const destination = useCallback((value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />, []);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme}>
        <PresentationRoot idiom={IDIOM[device]}>
          <NavigationStack key={version} metrics={METRICS[device]} idiom={device === "padFull" ? "pad" : device.startsWith("duo") ? "duo" : "phone"} root={root} destination={destination as never} />
        </PresentationRoot>
      </GlassProvider>
    </main>
  );
}

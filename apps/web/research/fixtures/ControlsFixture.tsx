"use client";

import * as Icons from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ComponentType, type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@adamexu/glass";
import { Gauge, type GaugeStyle } from "@adamexu/glass";
import { Link } from "@adamexu/glass";
import { ProgressView } from "@adamexu/glass";
import { Stepper } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Form, Label, List, Section, Text } from "@adamexu/glass";
import { COLORS } from "@adamexu/glass";
import { duoMetrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack } from "@adamexu/glass";

/** Web side of GlassDemo's controls fixture (ControlsFixture.swift): the same JSON scene, from `?scene=` or `window.__setControlsScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; icon?: string; disabled?: number; tint?: string; size?: string; number?: number; min?: number; max?: number; step?: number; manual?: number; hidden?: number; indeterminate?: number; current?: string; style?: string; minLabel?: string; maxLabel?: string; gradient?: string[] };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type ControlsSceneSpec = { scheme?: "light" | "dark"; device?: "phone" | "padFull" | "duoOuter" | "duoLandscape"; container?: string; title?: string; nav?: number; tint?: string; sections?: SectionSpec[] };

const METRICS = { phone: PHONE, padFull: padMetrics(true), duoOuter: duoMetrics("outer"), duoLandscape: duoMetrics("innerLandscape") };

declare global {
  interface Window {
    __setControlsScene?: (scene: ControlsSceneSpec) => void;
    __controlsScroll?: (y: number) => void;
    /** `value-P` (bars and gauges to P%, animated) and `snap-P`, as the sim's `-control`. */
    __controlsControl?: (verb: string, n: number) => void;
    __controlsLog?: [number, string][];
  }
}

const log = (what: string) => (window.__controlsLog ??= []).push([performance.now(), what]);

const iconOf = (name?: string) => {
  if (!name) return null;
  const key = name.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
  const I = (Icons as unknown as Record<string, ComponentType<{ size?: number | string }>>)[key];
  return I ? <I size={20} /> : null;
};

const titled = (r: RowSpec) => (r.icon ? <Label title={r.title} icon={iconOf(r.icon)} /> : <Text>{r.title}</Text>);

function rowOf(r: RowSpec, key: string, fraction: { value: number | null; animated: boolean }, sceneTint: string | undefined, numbers: Record<string, number>, setNumber: (key: string, v: number) => void): ReactElement {
  const tint = r.tint ?? sceneTint;
  const value = fraction.value ?? r.number ?? 0;
  switch (r.kind) {
    case "stepper": {
      const n = numbers[key] ?? r.number ?? 0;
      const title = <Text>{(r.title ?? "").replace("%d", String(Math.trunc(n)))}</Text>;
      const set = (v: number) => {
        setNumber(key, v);
        log(`value ${r.id ?? key} ${v}`);
      };
      if (r.manual) return <Stepper key={key} onIncrement={() => set(n + (r.step ?? 1))} onDecrement={() => set(n - (r.step ?? 1))} disabled={!!r.disabled} labelsHidden={!!r.hidden}>{title}</Stepper>;
      return <Stepper key={key} value={n} in={[r.min ?? 0, r.max ?? 10]} step={r.step ?? 1} disabled={!!r.disabled} labelsHidden={!!r.hidden} onChange={set}>{title}</Stepper>;
    }
    case "spinner":
      return <ProgressView key={key} controlSize={r.size as never} tint={tint}>{r.title ? r.title : undefined}</ProgressView>;
    case "bar":
      return (
        <ProgressView key={key} value={r.indeterminate ? null : value} total={r.max ?? 1} tint={tint} progressViewStyle={(r.style as never) ?? "automatic"} currentValueLabel={r.current}>
          {r.title ? <Text>{r.title}</Text> : undefined}
        </ProgressView>
      );
    case "gauge":
      return (
        <Gauge key={key} value={value} in={[r.min ?? 0, r.max ?? 1]} gaugeStyle={r.style === "default" || !r.style ? "automatic" : (r.style as GaugeStyle)} tint={r.gradient ?? tint} animated={fraction.animated} currentValueLabel={r.current} minimumValueLabel={r.minLabel} maximumValueLabel={r.maxLabel}>
          <Text>{r.title}</Text>
        </Gauge>
      );
    case "link":
      return <Link key={key} destination={`https://example.com/${r.id}`} tint={tint} disabled={!!r.disabled} openURL={(u) => {
        log(`action link ${u}`);
        return true;
      }}>{titled(r)}</Link>;
    default:
      return <Button key={key} buttonStyle="plain" disabled={!!r.disabled} onClick={() => log(`action ${r.id}`)}>{titled(r)}</Button>;
  }
}

function Body({ scene }: { scene: ControlsSceneSpec }) {
  const [fraction, setFraction] = useState<{ value: number | null; animated: boolean }>({ value: null, animated: false });
  useEffect(() => {
    window.__controlsControl = (verb, n) => {
      log(`control ${verb} ${n}`);
      setFraction({ value: n / 100, animated: verb === "value" });
    };
  }, []);
  const [numbers, setNumbers] = useState<Record<string, number>>({});
  const setNumber = useCallback((key: string, v: number) => setNumbers((all) => ({ ...all, [key]: v })), []);
  const rows = (s: SectionSpec, i: number) => (s.rows ?? []).map((r, k) => rowOf(r, r.id ?? `s${i}r${k}`, fraction, scene.tint, numbers, setNumber));
  if (scene.container === "none") {
    return (
      <div className="controls-alone" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20, padding: 20 }}>
        {(scene.sections ?? []).flatMap((s, i) => rows(s, i).map((el) => <div key={el.key} style={{ width: "100%" }}>{el}</div>))}
      </div>
    );
  }
  const body = (scene.sections ?? []).map((s, i) => <Section key={i} header={s.header} footer={s.footer}>{rows(s, i)}</Section>);
  return scene.container === "form" ? <Form>{body}</Form> : <List>{body}</List>;
}

export function ControlsFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<ControlsSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"title":"Controls","sections":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setControlsScene = (next) => {
      setScene(next);
      setVersion((v) => v + 1);
    };
    window.__controlsScroll = (y) => {
      for (const s of document.querySelectorAll(".nav-page__scroller, .list[data-standalone]")) s.scrollTop = y;
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const pad = scene.device === "padFull";
  const root = useMemo(() => (
    <NavigationPage title={scene.title ?? "Controls"}>
      <Body key={version} scene={scene} />
    </NavigationPage>
  ), [scene, version]);
  const destination = useCallback(() => <NavigationPage title="Detail" />, []);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme}>
        {scene.nav === 0 ? (
          <div className="controls-page" style={{ position: "absolute", inset: 0, paddingTop: pad ? 32 : scene.device?.startsWith("duo") ? 0 : 62, paddingRight: scene.device?.startsWith("duo") ? 84 : 0, boxSizing: "border-box", background: COLORS[scheme].plain, color: COLORS[scheme].label, fontFamily: "Inter, sans-serif", fontSize: 17 }}>
            <Body key={version} scene={scene} />
          </div>
        ) : (
          <NavigationStack key={version} metrics={METRICS[scene.device ?? "phone"]} idiom={pad ? "pad" : scene.device?.startsWith("duo") ? "duo" : "phone"} root={root} destination={destination as never} />
        )}
      </GlassProvider>
    </main>
  );
}

"use client";

import { Button, Form, Gauge, type GaugeVariant, GlassProvider, Label, Link, List, NavigationPage, NavigationStack, ProgressView, type ProgressViewSize, Section, Stepper, Text } from "@adamexu/glass";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { useScene } from "./controlScene";
import { fallbackMode } from "./forceFallback";
import "./fonts-woff2.css";
import { iconOf } from "./NavigationFixture";

// The research controls fixture, same scene JSON: rows in a List or Form in a navigation stack, or alone (`"container": "none"`, `"nav": 0`).
type RowSpec = { kind?: string; id?: string; title?: string; icon?: string; disabled?: number; tint?: string; size?: string; number?: number; min?: number; max?: number; step?: number; manual?: number; hidden?: number; indeterminate?: number; current?: string; style?: string; minLabel?: string; maxLabel?: string; gradient?: string[] };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
type Scene = { scheme?: "light" | "dark"; device?: "phone" | "padFull"; container?: string; title?: string; nav?: number; tint?: string; sections?: SectionSpec[] };
type Fraction = { value: number | null; animated: boolean };

const COLORS = { light: { plain: "rgb(255, 255, 255)", label: "#000" }, dark: { plain: "rgb(0, 0, 0)", label: "#fff" } };

const log = (what: string) => {
  const w = window as unknown as { __controlsLog?: [number, string][] };
  (w.__controlsLog ??= []).push([performance.now(), what]);
};

const titled = (r: RowSpec) => (r.icon ? <Label icon={iconOf(r.icon, 20)}>{r.title}</Label> : <Text>{r.title}</Text>);

function rowOf(r: RowSpec, key: string, fraction: Fraction, sceneTint: string | undefined, numbers: Record<string, number>, setNumber: (key: string, v: number) => void): ReactElement {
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
      if (r.manual) return <Stepper key={key} onIncrement={() => set(n + (r.step ?? 1))} onDecrement={() => set(n - (r.step ?? 1))} disabled={!!r.disabled} labelHidden={!!r.hidden} label={title} />;
      return <Stepper key={key} value={n} min={r.min ?? 0} max={r.max ?? 10} step={r.step ?? 1} disabled={!!r.disabled} labelHidden={!!r.hidden} onValueChange={set} label={title} />;
    }
    case "spinner":
      return <ProgressView key={key} size={r.size as ProgressViewSize} tint={tint} label={r.title ? r.title : undefined} />;
    case "bar":
      return <ProgressView key={key} value={r.indeterminate ? null : value} max={r.max ?? 1} tint={tint} variant={(r.style as "circular" | "linear") ?? "automatic"} currentValueLabel={r.current} label={r.title ? <Text>{r.title}</Text> : undefined} />;
    case "gauge":
      return (
        <Gauge
          key={key}
          value={value}
          min={r.min ?? 0}
          max={r.max ?? 1}
          variant={r.style === "default" || !r.style ? "automatic" : (r.style as GaugeVariant)}
          tint={r.gradient ?? tint}
          animated={fraction.animated}
          currentValueLabel={r.current}
          minimumValueLabel={r.minLabel}
          maximumValueLabel={r.maxLabel}
          label={<Text>{r.title}</Text>}
        />
      );
    case "link":
      return (
        <Link
          key={key}
          href={`https://example.com/${r.id}`}
          tint={tint}
          disabled={!!r.disabled}
          onOpen={(u) => {
            log(`action link ${u}`);
            return true;
          }}
        >
          {titled(r)}
        </Link>
      );
    default:
      return (
        <Button key={key} variant="plain" disabled={!!r.disabled} onClick={() => log(`action ${r.id}`)}>
          {titled(r)}
        </Button>
      );
  }
}

function Body({ scene }: { scene: Scene }) {
  const [fraction, setFraction] = useState<Fraction>({ value: null, animated: false });
  useEffect(() => {
    const w = window as unknown as { __controlsControl?: (verb: string, n: number) => void };
    w.__controlsControl = (verb, n) => {
      log(`control ${verb} ${n}`);
      setFraction({ value: n / 100, animated: verb === "value" });
    };
    return () => void delete w.__controlsControl;
  }, []);
  const [numbers, setNumbers] = useState<Record<string, number>>({});
  const setNumber = useCallback((key: string, v: number) => setNumbers((all) => ({ ...all, [key]: v })), []);
  const rows = (s: SectionSpec, i: number) => (s.rows ?? []).map((r, k) => rowOf(r, r.id ?? `s${i}r${k}`, fraction, scene.tint, numbers, setNumber));
  if (scene.container === "none") {
    return (
      <div className="controls-alone" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20, padding: 20 }}>
        {(scene.sections ?? []).flatMap((s, i) =>
          rows(s, i).map((el) => (
            <div key={el.key} style={{ width: "100%" }}>
              {el}
            </div>
          )),
        )}
      </div>
    );
  }
  const body = (scene.sections ?? []).map((s, i) => (
    <Section key={i} header={s.header} footer={s.footer}>
      {rows(s, i)}
    </Section>
  ));
  return scene.container === "form" ? <Form>{body}</Form> : <List>{body}</List>;
}

export function ControlsFixture() {
  const [scene, version] = useScene<Scene>("__setControlsScene");
  const scheme = scene.scheme ?? "light";
  const pad = scene.device === "padFull";
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__controlsScroll = (y: number) => {
      for (const s of document.querySelectorAll(".glass-nav-page__scroller, .glass-list[data-standalone]")) s.scrollTop = y;
    };
  }, []);
  const root = useMemo(
    () => (
      <NavigationPage title={scene.title ?? "Controls"}>
        <Body key={version} scene={scene} />
      </NavigationPage>
    ),
    [scene, version],
  );
  const destination = useCallback(() => <NavigationPage title="Detail" />, []);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme} idiom={pad ? "pad" : "phone"} fallback={fallbackMode()}>
        {scene.nav === 0 ? (
          <div className="controls-page" style={{ position: "absolute", inset: 0, paddingTop: pad ? 32 : 62, boxSizing: "border-box", background: COLORS[scheme].plain, color: COLORS[scheme].label, fontFamily: "Inter, sans-serif", fontSize: 17 }}>
            <Body key={version} scene={scene} />
          </div>
        ) : (
          <NavigationStack key={version} destination={destination}>
            {root}
          </NavigationStack>
        )}
      </GlassProvider>
    </main>
  );
}

"use client";

import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { SecureField, TextEditor, TextField, type TextFieldStyle } from "@adamexu/glass";
import { Form, List, Section } from "@adamexu/glass";
import { COLORS } from "@adamexu/glass";
import { duoMetrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";

/** Web side of GlassDemo's input fixture (InputFixture.swift): the same JSON scene, from `?scene=` or `window.__setInputScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; text?: string; disabled?: number; tint?: string; style?: string; lineMin?: number; lineMax?: number; lines?: number; minHeight?: number; height?: number; label?: string; prompt?: string };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type InputSceneSpec = { scheme?: "light" | "dark"; device?: "phone" | "padFull" | "duoOuter" | "duoLandscape"; container?: string; title?: string; nav?: number; clear?: number; tint?: string; sections?: SectionSpec[] };

const METRICS = { phone: PHONE, padFull: padMetrics(true), duoOuter: duoMetrics("outer"), duoLandscape: duoMetrics("innerLandscape") };

declare global {
  interface Window {
    __setInputScene?: (scene: InputSceneSpec) => void;
    __inputControl?: (verb: string, n?: number) => void;
    __inputLog?: [number, string][];
  }
}

const log = (what: string) => (window.__inputLog ??= []).push([performance.now(), what]);

function Field({ r, id, tint, texts, setText }: { r: RowSpec; id: string; tint?: string; texts: Record<string, string>; setText: (id: string, v: string) => void }): ReactElement {
  const shared = { text: texts[id] ?? r.text ?? "", onTextChange: (v: string) => {
    setText(id, v);
    log(`value ${id} ${v}`);
  }, disabled: !!r.disabled, tint: r.tint ?? tint, title: r.title, prompt: r.prompt, label: r.label, textFieldStyle: (r.style as TextFieldStyle) ?? "automatic" };
  if (r.kind === "secure") return <SecureField {...shared} />;
  if (r.kind === "multi") return <TextField {...shared} axis="vertical" lineLimit={r.lines ?? (r.lineMin ? [r.lineMin, r.lineMax ?? Infinity] : undefined)} />;
  if (r.kind === "editor") return <TextEditor {...shared} minHeight={r.minHeight} height={r.height} />;
  return <TextField {...shared} />;
}

function Body({ scene, texts, setText }: { scene: InputSceneSpec; texts: Record<string, string>; setText: (id: string, v: string) => void }) {
  const rows = (s: SectionSpec, i: number) => (s.rows ?? []).map((r, k) => {
    const id = r.id ?? `s${i}r${k}`;
    return <Field key={id} r={r} id={id} tint={scene.tint} texts={texts} setText={setText} />;
  });
  if (scene.container === "none") {
    return (
      <div className="input-alone" style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 20, padding: 20 }}>
        {(scene.sections ?? []).flatMap((s, i) => rows(s, i))}
      </div>
    );
  }
  const body = (scene.sections ?? []).map((s, i) => <Section key={i} header={s.header} footer={s.footer}>{rows(s, i)}</Section>);
  return scene.container === "list" ? <List>{body}</List> : <Form>{body}</Form>;
}

export function InputFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<InputSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"title":"Input","sections":[]}'));
  const [version, setVersion] = useState(0);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const setText = useCallback((id: string, v: string) => setTexts((all) => ({ ...all, [id]: v })), []);
  useEffect(() => {
    window.__setInputScene = (next) => {
      setTexts({});
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  const clear = useCallback(() => {
    log("action clear");
    setTexts((all) => {
      const empty: Record<string, string> = {};
      for (const k of document.querySelectorAll("[data-input-id]")) empty[k.getAttribute("data-input-id")!] = "";
      return Object.fromEntries([...Object.keys(all), ...Object.keys(empty)].map((k) => [k, ""]));
    });
    setScene((s) => ({ ...s, sections: s.sections?.map((g) => ({ ...g, rows: g.rows?.map((r) => ({ ...r, text: "" })) })) }));
  }, []);
  const scheme = scene.scheme ?? "light";
  const pad = scene.device === "padFull";
  const root = useMemo(() => (
    <NavigationPage title={scene.title ?? "Input"} toolbar={scene.clear ? <ToolbarItem title="Clear" icon={X} onAction={clear} /> : undefined}>
      <Body key={version} scene={scene} texts={texts} setText={setText} />
    </NavigationPage>
  ), [scene, version, texts, setText, clear]);
  const destination = useCallback(() => <NavigationPage title="Detail" />, []);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme}>
        {scene.nav === 0 ? (
          <div style={{ position: "absolute", inset: 0, paddingTop: pad ? 32 : scene.device?.startsWith("duo") ? 0 : 62, paddingRight: scene.device?.startsWith("duo") ? 84 : 0, boxSizing: "border-box", background: COLORS[scheme].plain, color: COLORS[scheme].label, fontFamily: "Inter, sans-serif", fontSize: 17 }}>
            <Body key={version} scene={scene} texts={texts} setText={setText} />
          </div>
        ) : (
          <NavigationStack key={version} metrics={METRICS[scene.device ?? "phone"]} idiom={pad ? "pad" : scene.device?.startsWith("duo") ? "duo" : "phone"} root={root} destination={destination as never} />
        )}
      </GlassProvider>
    </main>
  );
}

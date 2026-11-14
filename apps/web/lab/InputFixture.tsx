"use client";

import { Form, GlassProvider, List, NavigationPage, NavigationStack, SecureField, Section, TextEditor, TextField, type TextFieldVariant, ToolbarItem } from "@adamexu/glass";
import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { fallbackMode } from "./forceFallback";
import "./fonts-woff2.css";

/** The research input fixture's scene, from `?scene=` or `window.__setInputScene(scene)`: rows in a Form (or List) on a NavigationStack page, or with `"container":"none","nav":0` stacked on the plain page. */
type RowSpec = { kind?: string; id?: string; title?: string; text?: string; disabled?: number; tint?: string; style?: string; lineMin?: number; lineMax?: number; lines?: number; minHeight?: number; height?: number; label?: string; prompt?: string };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type InputSceneSpec = { scheme?: "light" | "dark"; device?: "phone" | "padFull" | "duoOuter" | "duoLandscape"; container?: string; title?: string; nav?: number; clear?: number; tint?: string; sections?: SectionSpec[] };

const PLAIN = { light: { plain: "rgb(255, 255, 255)", label: "#000" }, dark: { plain: "rgb(0, 0, 0)", label: "#fff" } };

const log = (what: string) => {
  const w = window as unknown as { __inputLog?: [number, string][] };
  (w.__inputLog ??= []).push([performance.now(), what]);
};

function Field({ r, id, tint, texts, setText }: { r: RowSpec; id: string; tint?: string; texts: Record<string, string>; setText: (id: string, v: string) => void }): ReactElement {
  const shared = {
    value: texts[id] ?? r.text ?? "",
    onValueChange: (v: string) => {
      setText(id, v);
      log(`value ${id} ${v}`);
    },
    disabled: !!r.disabled,
    tint: r.tint ?? tint,
    "aria-label": r.label ? undefined : r.title || undefined,
  };
  const labeled = { ...shared, placeholder: r.prompt ?? r.title ?? "", label: r.label, variant: (r.style as TextFieldVariant) ?? "automatic" };
  if (r.kind === "secure") return <SecureField {...labeled} />;
  if (r.kind === "multi") return <TextField {...labeled} axis="vertical" lineLimit={r.lines ?? (r.lineMin ? [r.lineMin, r.lineMax ?? Infinity] : undefined)} />;
  if (r.kind === "editor") return <TextEditor {...shared} minHeight={r.minHeight} height={r.height} />;
  return <TextField {...labeled} />;
}

function Body({ scene, texts, setText }: { scene: InputSceneSpec; texts: Record<string, string>; setText: (id: string, v: string) => void }) {
  const rows = (s: SectionSpec, i: number) =>
    (s.rows ?? []).map((r, k) => {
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
  const body = (scene.sections ?? []).map((s, i) => (
    <Section key={i} header={s.header} footer={s.footer}>
      {rows(s, i)}
    </Section>
  ));
  return scene.container === "list" ? <List>{body}</List> : <Form>{body}</Form>;
}

export function InputFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<InputSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"title":"Input","container":"none","nav":0,"sections":[]}'));
  const [version, setVersion] = useState(0);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const setText = useCallback((id: string, v: string) => setTexts((all) => ({ ...all, [id]: v })), []);
  useEffect(() => {
    (window as unknown as { __setInputScene?: (scene: InputSceneSpec) => void }).__setInputScene = (next) => {
      setTexts({});
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  const clear = useCallback(() => {
    log("action clear");
    setTexts((all) => Object.fromEntries(Object.keys(all).map((k) => [k, ""])));
    setScene((sc) => ({ ...sc, sections: sc.sections?.map((g) => ({ ...g, rows: g.rows?.map((r) => ({ ...r, text: "" })) })) }));
  }, []);
  const root = useMemo(
    () => (
      <NavigationPage title={scene.title ?? "Input"} toolbar={scene.clear ? <ToolbarItem label="Clear" icon={<X />} onClick={clear} /> : undefined}>
        <Body key={version} scene={scene} texts={texts} setText={setText} />
      </NavigationPage>
    ),
    [scene, version, texts, setText, clear],
  );
  const destination = useCallback(() => <NavigationPage title="Detail" />, []);
  const scheme = scene.scheme ?? "light";
  const pad = scene.device === "padFull";
  const duo = scene.device?.startsWith("duo");
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme} idiom={pad ? "pad" : "phone"} fallback={fallbackMode()}>
        {scene.nav === 0 ? (
          <div style={{ position: "absolute", inset: 0, paddingTop: pad ? 32 : duo ? 0 : 62, paddingRight: duo ? 84 : 0, boxSizing: "border-box", background: PLAIN[scheme].plain, color: PLAIN[scheme].label, fontFamily: "Inter, sans-serif", fontSize: 17 }}>
            <Body key={version} scene={scene} texts={texts} setText={setText} />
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

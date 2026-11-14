"use client";

import * as Icons from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ComponentType, type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Form, Label, LabeledContent, List, type ListStyle, NavigationLink, Section, type SwipeAction, SwipeActions, Text } from "@adamexu/glass";
import { duoMetrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { SegmentedPicker } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";

/** Web side of GlassDemo's list fixture (ListFixture.swift): the same JSON scene, from `?scene=` or `window.__setListScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; subtitle?: string; value?: string; icon?: string; on?: number; disabled?: number; role?: string; style?: string; number?: number; max?: number; step?: number; minIcon?: string; maxIcon?: string; options?: string[] };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type ListSceneSpec = { edit?: number; selection?: number; move?: number; delete?: number; swipe?: { title: string; role?: "destructive"; tint?: string; edge?: string }[]; scheme?: "light" | "dark"; device?: "phone" | "padFull" | "padWindow" | "duoOuter" | "duoLandscape" | "duoPortrait"; container?: string; style?: string; title?: string; mode?: string; nav?: number; search?: number; items?: { icon?: string; title?: string }[]; rows?: RowSpec[]; sections?: SectionSpec[] };

const METRICS = { phone: PHONE, padFull: padMetrics(true), padWindow: padMetrics(false), duoOuter: duoMetrics("outer"), duoLandscape: duoMetrics("innerLandscape"), duoPortrait: duoMetrics("innerPortrait") };

declare global {
  interface Window {
    __setListScene?: (scene: ListSceneSpec) => void;
    __listScroll?: (y: number) => void;
    __listActions?: string[];
    /** `delete-N`, `insert-N`, `move-N`, `edit-0/1`, as the sim's `-control`. */
    __listControl?: (verb: string, n: number) => void;
  }
}

const iconOf = (name?: string) => {
  if (!name) return undefined;
  const key = name.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
  return (Icons as unknown as Record<string, ComponentType<{ size?: number | string; strokeWidth?: number | string }>>)[key];
};

function icon(name?: string) {
  const I = iconOf(name);
  return I ? <I size={20} /> : null;
}

const logged = (id: string) => () => (window.__listActions ??= []).push(id);

export function rowOf(r: RowSpec, key: string) {
  const title = r.subtitle ? <Text subtitle={r.subtitle}>{r.title}</Text> : r.icon ? <Label title={r.title} icon={icon(r.icon)} /> : <Text>{r.title}</Text>;
  switch (r.kind) {
    case "label":
      return <Label key={key} title={r.title} icon={icon(r.icon)} />;
    case "toggle":
      return (
        <Toggle key={key} defaultOn={!!r.on} disabled={!!r.disabled}>
          {title}
        </Toggle>
      );
    case "slider":
      return <Slider key={key} aria-label={r.title} defaultValue={r.number ?? 0.5} in={[0, r.max ?? 1]} step={r.step || undefined} minimumValueLabel={icon(r.minIcon)} maximumValueLabel={icon(r.maxIcon)} />;
    case "button":
      return (
        <Button key={key} role={r.role as never} disabled={!!r.disabled} onClick={logged(r.id ?? key)}>
          {title}
        </Button>
      );
    case "styled":
      return (
        <Button key={key} buttonStyle={(r.style ?? "plain") as never} onClick={logged(r.id ?? key)}>
          {r.title}
        </Button>
      );
    case "link":
      return (
        <NavigationLink key={key} value={0}>
          {r.value ? <LabeledContent title={title} value={r.value} /> : title}
        </NavigationLink>
      );
    case "labeled":
      return <LabeledContent key={key} title={title} value={r.value} />;
    case "segmented":
      return <SegmentedPicker key={key} aria-label={r.title} defaultSelection={r.value ?? "One"} segments={(r.options ?? ["One", "Two", "Three"]).map((o) => ({ value: o, label: o }))} />;
    default:
      return <Text key={key} subtitle={r.subtitle}>{r.title}</Text>;
  }
}

type Row = RowSpec & { id: string };
type Sec = Omit<SectionSpec, "rows"> & { id: number; rows: Row[] };
const sectionsOf = (scene: ListSceneSpec): Sec[] =>
  scene.rows
    ? [{ id: 0, rows: scene.rows.map((r, i) => ({ ...r, id: r.id ?? `r${i}` })) }]
    : (scene.sections ?? []).map((s, i) => ({ ...s, id: i, rows: (s.rows ?? []).map((r, k) => ({ ...r, id: r.id ?? `s${i}r${k}` })) }));

function ListBody({ scene }: { scene: ListSceneSpec }) {
  const [sections, setSections] = useState(() => sectionsOf(scene));
  const [editing, setEditing] = useState(!!scene.edit);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    let made = 0;
    window.__listControl = (verb, n) => {
      if (verb === "edit") setEditing(n === 1);
      else
        setSections((all) => {
          const first = all[0];
          const rows = [...first.rows];
          if (verb === "delete") rows.splice(n, 1);
          if (verb === "insert") rows.splice(n, 0, { kind: "text", title: `New ${(made += 1)}`, id: `new${made}` });
          if (verb === "move") rows.unshift(...rows.splice(n, 1));
          return [{ ...first, rows }, ...all.slice(1)];
        });
    };
  }, []);
  const change = (si: number, f: (rows: Sec["rows"]) => Sec["rows"]) => setSections((all) => all.map((x, i) => (i === si ? { ...x, rows: f(x.rows) } : x)));
  const remove = (si: number, ri: number) => change(si, (rows) => rows.filter((_, i) => i !== ri));
  const swipe = (scene.swipe ?? []).map((a) => ({ ...a }));
  const wrap = (el: ReactElement, r: Row, si: number) => {
    if (!swipe.length) return el;
    const of = (edge: boolean): SwipeAction[] => swipe.filter((a) => (a.edge === "leading") === edge).map((a) => ({ title: a.title, role: a.role, tint: a.tint, onAction: () => {
      (window.__listActions ??= []).push(`swipe-${a.title}`);
      if (a.role === "destructive") change(si, (rows) => rows.filter((x) => x.id !== r.id));
    } }));
    return (
      <SwipeActions key={r.id} trailing={of(false)} leading={of(true)}>
        {el}
      </SwipeActions>
    );
  };
  const body = sections.map((s, si) => {
    const rows = s.rows.map((r) => wrap(rowOf(r, r.id), r, si));
    return scene.rows ? (
      <Section key={s.id} onDelete={scene.delete ? (i) => remove(si, i) : undefined} onMove={scene.move ? (a, b) => change(si, (all) => { const n = [...all]; const [x] = n.splice(a, 1); n.splice(a < b ? b - 1 : b, 0, x); return n; }) : undefined}>
        {rows}
      </Section>
    ) : (
      <Section key={s.id} header={s.header} footer={s.footer} onDelete={scene.delete ? (i) => remove(si, i) : undefined} onMove={scene.move ? (a, b) => change(si, (all) => { const n = [...all]; const [x] = n.splice(a, 1); n.splice(a < b ? b - 1 : b, 0, x); return n; }) : undefined}>
        {rows}
      </Section>
    );
  });
  const common = { editMode: editing ? ("active" as const) : ("inactive" as const), selection: scene.selection ? selected : undefined, onSelectionChange: setSelected };
  return scene.container === "form" ? <Form {...common}>{body}</Form> : <List listStyle={(scene.style ?? "automatic") as ListStyle} {...common}>{body}</List>;
}

export function ListFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<ListSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"title":"Title","rows":[{"title":"Row"}]}'));
  const [version, setVersion] = useState(0);
  const [path, setPath] = useState<number[]>([]);
  useEffect(() => {
    window.__setListScene = (next) => {
      setScene(next);
      setPath([]);
      setVersion((v) => v + 1);
    };
    window.__listScroll = (y) => {
      for (const s of document.querySelectorAll(".nav-page__scroller, .list[data-standalone]")) s.scrollTop = y;
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const root = useMemo(
    () => (
      <NavigationPage title={scene.title ?? "Title"} titleDisplayMode={(scene.mode as never) ?? "automatic"} searchable={!!scene.search} toolbar={<>{(scene.items ?? []).map((t, i) => <ToolbarItem key={i} title={t.title} icon={iconOf(t.icon) as never} />)}</>}>
        <ListBody key={version} scene={scene} />
      </NavigationPage>
    ),
    [scene, version],
  );
  const destination = useCallback(
    () => (
      <NavigationPage title="Detail">
        <List>
          {Array.from({ length: 30 }, (_, i) => (
            <Text key={i}>Row {i + 1}</Text>
          ))}
        </List>
      </NavigationPage>
    ),
    [],
  );
  const pad = scene.device === "padFull" || scene.device === "padWindow";
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme}>
        <NavigationStack key={version} metrics={METRICS[scene.device ?? "phone"]} idiom={pad ? "pad" : scene.device?.startsWith("duo") ? "duo" : "phone"} root={root} destination={destination as never} path={path} onPathChange={(next) => setPath(next as number[])} />
      </GlassProvider>
    </main>
  );
}

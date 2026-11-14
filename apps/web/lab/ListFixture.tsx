"use client";

import { Button, type ButtonVariant, Form, GlassProvider, Label, LabeledContent, List, type ListVariant, NavigationLink, NavigationPage, NavigationStack, Section, SegmentedControl, Slider, type SwipeAction, SwipeActions, Switch, Text, ToolbarItem } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";
import { iconOf } from "./NavigationFixture";

/** The research list fixture's scene, from `?scene=` or `window.__setListScene(scene)`. */
type RowSpec = { kind?: string; id?: string; title?: string; subtitle?: string; value?: string; icon?: string; on?: number; disabled?: number; role?: string; style?: string; number?: number; max?: number; step?: number; minIcon?: string; maxIcon?: string; options?: string[] };
type SectionSpec = { header?: string; footer?: string; rows?: RowSpec[] };
export type ListScene = { edit?: number; selection?: number; move?: number; delete?: number; swipe?: { title: string; role?: "destructive"; tint?: string; edge?: string }[]; scheme?: "light" | "dark"; device?: "phone" | "padFull"; container?: string; style?: string; title?: string; mode?: string; search?: number; items?: { icon?: string; title?: string }[]; rows?: RowSpec[]; sections?: SectionSpec[] };

const icon = (name?: string) => iconOf(name, 20) ?? null;

const logged = (id: string) => () => {
  const w = window as unknown as { __listActions?: string[] };
  (w.__listActions ??= []).push(id);
};

export function rowOf(r: RowSpec, key: string) {
  const title = r.subtitle ? <Text subtitle={r.subtitle}>{r.title}</Text> : r.icon ? <Label icon={icon(r.icon)}>{r.title}</Label> : <Text>{r.title}</Text>;
  switch (r.kind) {
    case "label":
      return (
        <Label key={key} icon={icon(r.icon)}>
          {r.title}
        </Label>
      );
    case "toggle":
      return (
        <Switch key={key} defaultChecked={!!r.on} disabled={!!r.disabled}>
          {title}
        </Switch>
      );
    case "slider":
      return <Slider key={key} aria-label={r.title} defaultValue={r.number ?? 0.5} min={0} max={r.max ?? 1} step={r.step || undefined} minLabel={icon(r.minIcon)} maxLabel={icon(r.maxIcon)} />;
    case "button":
      return (
        <Button key={key} destructive={r.role === "destructive"} disabled={!!r.disabled} onClick={logged(r.id ?? key)}>
          {title}
        </Button>
      );
    case "styled":
      return (
        <Button key={key} variant={(r.style ?? "plain") as ButtonVariant} onClick={logged(r.id ?? key)}>
          {r.title}
        </Button>
      );
    case "link":
      return (
        <NavigationLink key={key} value={0}>
          {r.value ? <LabeledContent label={title} value={r.value} /> : title}
        </NavigationLink>
      );
    case "labeled":
      return <LabeledContent key={key} label={title} value={r.value} />;
    case "segmented":
      return <SegmentedControl key={key} aria-label={r.title} defaultValue={r.value ?? "One"} items={(r.options ?? ["One", "Two", "Three"]).map((o) => ({ value: o, label: o }))} />;
    default:
      return (
        <Text key={key} subtitle={r.subtitle}>
          {r.title}
        </Text>
      );
  }
}

type Row = RowSpec & { id: string };
type Sec = Omit<SectionSpec, "rows"> & { id: number; rows: Row[] };
const sectionsOf = (scene: ListScene): Sec[] =>
  scene.rows
    ? [{ id: 0, rows: scene.rows.map((r, i) => ({ ...r, id: r.id ?? `r${i}` })) }]
    : (scene.sections ?? []).map((s, i) => ({ ...s, id: i, rows: (s.rows ?? []).map((r, k) => ({ ...r, id: r.id ?? `s${i}r${k}` })) }));

function ListBody({ scene }: { scene: ListScene }) {
  const [sections, setSections] = useState(() => sectionsOf(scene));
  const [editing, setEditing] = useState(!!scene.edit);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    let made = 0;
    (window as unknown as Record<string, unknown>).__listControl = (verb: string, n: number) => {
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
  const move = (si: number) => (a: number, b: number) =>
    change(si, (all) => {
      const n = [...all];
      const [x] = n.splice(a, 1);
      n.splice(a < b ? b - 1 : b, 0, x);
      return n;
    });
  const swipe = scene.swipe ?? [];
  const wrap = (el: ReactElement, r: Row, si: number) => {
    if (!swipe.length) return el;
    const of = (edge: boolean): SwipeAction[] =>
      swipe
        .filter((a) => (a.edge === "leading") === edge)
        .map((a) => ({
          label: a.title,
          destructive: a.role === "destructive",
          tint: a.tint,
          onClick: () => {
            logged(`swipe-${a.title}`)();
            if (a.role === "destructive") change(si, (rows) => rows.filter((x) => x.id !== r.id));
          },
        }));
    return (
      <SwipeActions key={r.id} trailing={of(false)} leading={of(true)}>
        {el}
      </SwipeActions>
    );
  };
  const body = sections.map((s, si) => (
    <Section key={s.id} header={scene.rows ? undefined : s.header} footer={scene.rows ? undefined : s.footer} onDelete={scene.delete ? (i) => remove(si, i) : undefined} onMove={scene.move ? move(si) : undefined}>
      {s.rows.map((r) => wrap(rowOf(r, r.id), r, si))}
    </Section>
  ));
  const common = { editing, selection: scene.selection ? selected : undefined, onSelectionChange: setSelected };
  return scene.container === "form" ? <Form {...common}>{body}</Form> : <List variant={(scene.style ?? "automatic") as ListVariant} {...common}>{body}</List>;
}

export function ListFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<ListScene>(() => JSON.parse(params.get("scene") ?? '{"title":"Title","rows":[{"title":"Row"}]}'));
  const [version, setVersion] = useState(0);
  const [path, setPath] = useState<number[]>([]);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__setListScene = (next: ListScene) => {
      setScene(next);
      setPath([]);
      setVersion((v) => v + 1);
    };
    w.__listScroll = (y: number) => {
      for (const s of document.querySelectorAll(".glass-nav-page__scroller, .glass-list[data-standalone]")) s.scrollTop = y;
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const root = useMemo(
    () => (
      <NavigationPage
        title={scene.title ?? "Title"}
        titleDisplayMode={(scene.mode as never) ?? "automatic"}
        searchable={!!scene.search}
        toolbar={
          <>
            {(scene.items ?? []).map((t, i) => (
              <ToolbarItem key={i} label={t.title} icon={iconOf(t.icon)} />
            ))}
          </>
        }
      >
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
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme} idiom={scene.device === "padFull" ? "pad" : "phone"} fallback={fallbackMode()}>
        <NavigationStack key={version} destination={destination} path={path} onPathChange={setPath}>
          {root}
        </NavigationStack>
      </GlassProvider>
    </main>
  );
}

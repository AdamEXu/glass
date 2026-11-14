"use client";

import { Check } from "lucide-react";
import { type ReactElement, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LabeledContent, List, ListRowAction, Section, Text } from "../list/List";
import { NavigationPage, type NavigationPageProps, useNavigation, useNavigationPage } from "../navigation/NavigationStack";
import { usePresentationEnvironment } from "../presentation/layer";
import { SegmentedPicker } from "../segmented/SegmentedPicker";
import { MenuPicker } from "../menu/Menu";
import { Wheel, type WheelColumn } from "./Wheel";
import "./pickers.css";

export type PickerStyle = "automatic" | "segmented" | "menu" | "navigationLink" | "wheel";

/** What a navigation-link Picker pushes: `.navigationDestination`'s value, turned to its page by `pickerDestination`. */
class PickerPage {
  constructor(public title: string, public options: string[], public current: () => string | undefined, public select: (v: string) => void) {}
}

/** The list of options: tapping another selects it and goes back; the one selected wears the check. */
function Choice({ title, on, onPick }: { title: string; on: boolean; onPick: () => void }) {
  const actionRef = useContext(ListRowAction);
  useLayoutEffect(() => {
    if (actionRef) actionRef.current = onPick;
  });
  return (
    <span className="picker-choice">
      <Text>{title}</Text>
      {on ? <Check className="picker-check" size={22} strokeWidth={2.25} aria-hidden="true" /> : null}
    </span>
  );
}
Choice.listRowKind = () => "press" as const;

function PickerList({ page }: { page: PickerPage }) {
  const [, redraw] = useState(0);
  const nav = useNavigation();
  const pageInfo = useNavigationPage();
  const current = page.current();
  return (
    // (A list of no header under an inline title: lower than List's own first section, measured.)
    <List style={{ paddingTop: pageInfo?.idiom === "pad" ? 36 : pageInfo?.idiom === "phone" ? 34.67 : 0 }}>
      <Section>
        {page.options.map((o) => (
          <Choice
            key={o}
            title={o}
            on={o === current}
            onPick={() => {
              if (o === page.current()) return;
              page.select(o);
              redraw((n) => n + 1);
              nav?.pop();
            }}
          />
        ))}
      </Section>
    </List>
  );
}

/** Give NavigationStack's `destination` this first: a Picker's page, or null for your own values. */
export function pickerDestination(value: unknown): ReactElement<NavigationPageProps> | null {
  if (!(value instanceof PickerPage)) return null;
  return (
    <NavigationPage title={value.title} titleDisplayMode="inline">
      <PickerList page={value} />
    </NavigationPage>
  );
}

/**
 * SwiftUI's `Picker(_:selection:content:)`, with `.pickerStyle`. `navigationLink` composes List and NavigationStack (the stack's `destination`
 * must try `pickerDestination` first); `segmented` is SegmentedPicker; `menu` is MenuPicker; `wheel` the Wheel.
 */
export function Picker({ title, options, selection, defaultSelection, onChange, pickerStyle = "automatic", disabled = false, tint }: { title: string; options: string[]; selection?: string; defaultSelection?: string; onChange?: (v: string) => void; pickerStyle?: PickerStyle; disabled?: boolean; tint?: string; children?: ReactNode }) {
  const [own, setOwn] = useState(defaultSelection ?? options[0]);
  const value = selection ?? own;
  const change = (v: string) => {
    setOwn(v);
    onChange?.(v);
  };
  const latest = useRef({ value, change });
  useLayoutEffect(() => {
    latest.current = { value, change };
  });
  const nav = useNavigation();
  // The row's width on a phone; the Duo's and iPad's rows weren't measured with this style.
  const { idiom } = usePresentationEnvironment();
  const wheelWidth = idiom === "duoOuter" ? 322 : idiom === "phone" ? 330 : 320;
  const actionRef = useContext(ListRowAction);
  // eslint-disable-next-line react-hooks/refs -- read when the page asks, not in render.
  const page = useMemo(() => new PickerPage(title, options, () => latest.current.value, (v) => latest.current.change(v)), [title, options]);
  useEffect(() => {
    if (actionRef) actionRef.current = () => nav?.push(page);
  });
  const menuOptions = useMemo(() => options.map((o) => ({ value: o, title: o })), [options]);
  const columns = useMemo<WheelColumn[]>(() => [{ id: "option", x: [9, 9], width: [wheelWidth - 18, wheelWidth - 18], align: "center", min: 0, max: options.length - 1, label: title, text: (i) => options[i] ?? "", valueText: (i) => options[i] ?? "" }], [options, title, wheelWidth]);
  if (pickerStyle === "segmented") return <SegmentedPicker segments={options.map((o) => ({ value: o, label: o }))} selection={value} onChange={change} disabled={disabled} aria-label={title} />;
  if (pickerStyle === "wheel") return <Wheel aria-label={title} width={wheelWidth} row={30} fontSize={17} columns={columns} values={{ option: Math.max(0, options.indexOf(value)) }} disabled={disabled} onChange={(_, i) => change(options[i])} />;
  if (pickerStyle === "navigationLink") return <LabeledContent title={<Text>{title}</Text>} value={value} />;
  return (
    <LabeledContent title={<Text>{title}</Text>}>
      {/* (Its button overhangs the row's line, as on iOS the row isn't taller for it.) */}
      <span className="picker-menu-row">
        <MenuPicker options={menuOptions} selection={value} onChange={change} tint={tint} disabled={disabled} aria-label={title} />
      </span>
    </LabeledContent>
  );
}
Picker.listRowKind = (props: { pickerStyle?: PickerStyle; disabled?: boolean }) => (props.pickerStyle === "navigationLink" ? ("link" as const) : null);

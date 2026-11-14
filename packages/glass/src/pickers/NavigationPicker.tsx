"use client";

import { type ReactNode, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LabeledContent, List, ListRowAction, Section, Text } from "../list/List";
import { NavigationPage, useNavigation, useNavigationPage } from "../navigation/NavigationStack";
import { CheckGlyph } from "../navigation/icons";
import { PageValue } from "../navigation/page-value";

export type NavigationPickerOption<T extends string = string> = { value: T; label: string; disabled?: boolean };

export type NavigationPickerProps<T extends string = string> = {
  label: ReactNode;
  title?: string;
  options: NavigationPickerOption<T>[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  disabled?: boolean;
  name?: string;
};

type Latest = { value: string | undefined; change: (value: string) => void };

class PickerPage extends PageValue {
  constructor(
    readonly title: string,
    readonly options: NavigationPickerOption[],
    readonly latest: { current: Latest },
  ) {
    super();
  }
  render() {
    return (
      <NavigationPage title={this.title} titleDisplayMode="inline">
        <PickerList page={this} />
      </NavigationPage>
    );
  }
}

function Choice({ label, on, disabled, onPick }: { label: string; on: boolean; disabled?: boolean; onPick: () => void }) {
  const action = useContext(ListRowAction);
  useLayoutEffect(() => {
    if (action) action.current = disabled ? null : onPick;
  });
  return (
    <span className="glass-picker-choice" data-disabled={disabled ? "" : undefined}>
      <Text>{label}</Text>
      {on ? (
        <span className="glass-picker-check" role="img" aria-label="Selected">
          <CheckGlyph size={22} strokeWidth={2.25} />
        </span>
      ) : null}
    </span>
  );
}
Choice.listRowKind = () => "press" as const;

const LIST_TOP = { phone: 34.67, pad: 36, duo: 0 };

function PickerList({ page }: { page: PickerPage }) {
  const [, redraw] = useState(0);
  const nav = useNavigation();
  const where = useNavigationPage();
  const current = page.latest.current.value;
  return (
    <List style={{ paddingTop: LIST_TOP[where?.idiom ?? "phone"] }} aria-label={page.title}>
      <Section>
        {page.options.map((o) => (
          <Choice
            key={o.value}
            label={o.label}
            on={o.value === current}
            disabled={o.disabled}
            onPick={() => {
              if (o.value === page.latest.current.value) return;
              page.latest.current.change(o.value);
              redraw((n) => n + 1);
              nav?.pop();
            }}
          />
        ))}
      </Section>
    </List>
  );
}

export function NavigationPicker<T extends string = string>({ label, title, options, value, defaultValue, onValueChange, disabled = false, name }: NavigationPickerProps<T>) {
  const [own, setOwn] = useState<T | undefined>(defaultValue ?? options[0]?.value);
  const selected = value ?? own;
  const latest = useRef<Latest>({ value: selected, change: () => {} });
  useLayoutEffect(() => {
    latest.current = {
      value: selected,
      change: (v) => {
        if (value === undefined) setOwn(v as T);
        onValueChange?.(v as T);
      },
    };
  });
  const nav = useNavigation();
  const action = useContext(ListRowAction);
  const pageTitle = title ?? (typeof label === "string" ? label : "");
  const page = useMemo(() => new PickerPage(pageTitle, options, latest), [pageTitle, options]);
  useLayoutEffect(() => {
    if (action) action.current = () => nav?.push(page);
  });
  const shown = options.find((o) => o.value === selected)?.label;
  return (
    <>
      <LabeledContent label={<Text>{label}</Text>} value={shown} />
      {name ? <input type="hidden" name={name} value={selected ?? ""} disabled={disabled} /> : null}
    </>
  );
}
NavigationPicker.listRowKind = () => "link" as const;

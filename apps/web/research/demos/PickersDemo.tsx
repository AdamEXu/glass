"use client";

import { useCallback, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Form, Section, Text } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack } from "@adamexu/glass";
import { ColorPicker } from "@adamexu/glass";
import { DatePicker } from "@adamexu/glass";
import { Picker, pickerDestination } from "@adamexu/glass";
import { type Idiom } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

type Device = "phone" | "pad" | "duoOuter" | "duoLandscape";
const SIZES: Record<Device, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoLandscape: { width: 951, height: 669, radius: 40 },
};
const metricsOf = (device: Device): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));
const IDIOMS: Record<Device, Idiom> = { phone: "phone", pad: "pad", duoOuter: "duoOuter", duoLandscape: "duoInner" };
const FLAVORS = ["Vanilla", "Chocolate", "Strawberry"];
const LOCALES = { "en-US": "English", "en-GB": "UK", "de-DE": "Deutsch", "ja-JP": "日本語", "ar-EG": "العربية" } as const;

/** GlassDemo's Pickers tab, then the styles it doesn't show. */
function Body({ locale, more, date, setDate, color, setColor }: { locale: string; more: boolean; date: Date; setDate: (d: Date) => void; color: string; setColor: (c: string) => void }) {
  return (
    <Form>
      <Section header="Segmented">
        <Picker title="Flavor" options={FLAVORS} pickerStyle="segmented" />
      </Section>
      <Section header="Menu & Navigation">
        <Picker title="Menu Picker" options={FLAVORS} defaultSelection="Chocolate" pickerStyle="menu" />
        <Picker title="Navigation Picker" options={FLAVORS} defaultSelection="Strawberry" pickerStyle="navigationLink" />
      </Section>
      <Section header="Date Picker">
        <DatePicker selection={date} onChange={setDate} locale={locale}>
          <Text>Date &amp; Time</Text>
        </DatePicker>
        <DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="graphical" locale={locale}>
          <Text>Calendar</Text>
        </DatePicker>
      </Section>
      <Section header="Color Picker">
        <ColorPicker selection={color} onChange={setColor}>
          <Text>Color</Text>
        </ColorPicker>
      </Section>
      {more ? (
        <Section header="Wheels">
          <DatePicker selection={date} onChange={setDate} datePickerStyle="wheel" locale={locale}>
            <Text>Date &amp; Time</Text>
          </DatePicker>
          <DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="wheel" locale={locale}>
            <Text>Date</Text>
          </DatePicker>
          <DatePicker selection={date} onChange={setDate} displayedComponents="hourAndMinute" datePickerStyle="wheel" locale={locale}>
            <Text>Time</Text>
          </DatePicker>
          <Picker title="Flavor" options={FLAVORS} defaultSelection="Chocolate" pickerStyle="wheel" />
        </Section>
      ) : null}
      {more ? (
        <Section header="Compact">
          <DatePicker selection={date} onChange={setDate} displayedComponents="date" locale={locale}>
            <Text>Date</Text>
          </DatePicker>
          <DatePicker selection={date} onChange={setDate} displayedComponents="hourAndMinute" locale={locale}>
            <Text>Time</Text>
          </DatePicker>
          <DatePicker selection={date} onChange={setDate} disabled locale={locale}>
            <Text>Disabled</Text>
          </DatePicker>
          <ColorPicker defaultSelection="#FF2D55" supportsOpacity={false}>
            <Text>No opacity</Text>
          </ColorPicker>
          <ColorPicker defaultSelection="#34C75980">
            <Text>Half</Text>
          </ColorPicker>
        </Section>
      ) : null}
    </Form>
  );
}

export function PickersDemo() {
  const [settings, setSettings] = useDemoSettings();
  const { scheme } = settings;
  const [device, setDevice] = useState<Device>("phone");
  const [locale, setLocale] = useState<keyof typeof LOCALES>("en-US");
  const [more, setMore] = useState("tab");
  const [date, setDate] = useState(() => new Date());
  const [color, setColor] = useState("#0088FF");
  const metrics = useMemo(() => metricsOf(device), [device]);
  const root = useMemo(
    () => (
      <NavigationPage title="Pickers">
        <Body locale={locale} more={more === "all"} date={date} setDate={setDate} color={color} setColor={setColor} />
      </NavigationPage>
    ),
    [locale, more, date, color],
  );
  const destination = useCallback((value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />, []);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const size = SIZES[device];
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d9d9de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div ref={setFrame} className="nav-device" style={{ ...size, borderRadius: size.radius, background: scheme === "dark" ? "#000" : "#fff", position: "relative" }}>
            <PresentationRoot idiom={IDIOMS[device]} window={{ width: size.width, height: size.height, x: 0, y: 0 }} root={frame}>
              <NavigationStack key={device} root={root} destination={destination as never} metrics={metrics} idiom={device === "phone" ? "phone" : device === "pad" ? "pad" : "duo"} />
            </PresentationRoot>
          </div>
        </div>
        <DemoPanel title="Pickers" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo out" }, { value: "duoLandscape", label: "Duo in" }]} onChange={setDevice} />
          <Segmented label="Show" value={more} options={[{ value: "tab", label: "The tab" }, { value: "all", label: "Everything" }]} onChange={setMore} />
          <Segmented label="Locale" value={locale} options={Object.entries(LOCALES).map(([value, label]) => ({ value: value as keyof typeof LOCALES, label }))} onChange={setLocale} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}

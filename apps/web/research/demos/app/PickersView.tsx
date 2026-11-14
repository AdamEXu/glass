"use client";

import { useCallback, useState } from "react";
import { Form, Section, Text } from "@adamexu/glass";
import { NavigationPage, NavigationStack, SystemBackChevron } from "@adamexu/glass";
import { ColorPicker } from "@adamexu/glass";
import { DatePicker } from "@adamexu/glass";
import { Picker, pickerDestination } from "@adamexu/glass";
import { useDevice } from "./device";

const FLAVORS = ["Vanilla", "Chocolate", "Strawberry"];

/** `Color.blue`, as a color well shows it. */
const BLUE = "#0088FF";

/** PickersView.swift. */
export function PickersView() {
  const device = useDevice();
  const [segment, setSegment] = useState("Vanilla");
  const [menu, setMenu] = useState("Chocolate");
  const [navigation, setNavigation] = useState("Strawberry");
  const [date, setDate] = useState(() => new Date());
  const [color, setColor] = useState(BLUE);
  const destination = useCallback((value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />, []);
  return (
    <NavigationStack
      idiom={device.tabs}
      metrics={device.metrics}
      tabBar={device.tabBar}
      backIcon={SystemBackChevron}
      inlineTitleOffset={-1}
      destination={destination as never}
      root={
        <NavigationPage title="Pickers">
          <Form>
            <Section header="Segmented">
              <Picker title="Flavor" options={FLAVORS} selection={segment} onChange={setSegment} pickerStyle="segmented" />
            </Section>
            <Section header="Menu & Navigation">
              <Picker title="Menu Picker" options={FLAVORS} selection={menu} onChange={setMenu} pickerStyle="menu" />
              <Picker title="Navigation Picker" options={FLAVORS} selection={navigation} onChange={setNavigation} pickerStyle="navigationLink" />
            </Section>
            <Section header="Date Picker">
              <DatePicker selection={date} onChange={setDate}>
                <Text>Date & Time</Text>
              </DatePicker>
              <DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="graphical">
                <Text>Calendar</Text>
              </DatePicker>
            </Section>
            <Section header="Color Picker">
              <ColorPicker selection={color} onChange={setColor}>
                <Text>Color</Text>
              </ColorPicker>
            </Section>
          </Form>
        </NavigationPage>
      }
    />
  );
}

"use client";

import {
  Form,
  Label,
  LabeledContent,
  List,
  NavigationLink,
  NavigationPage,
  NavigationStack,
  Picker,
  pickerDestination,
  Section,
  Slider,
  Stepper,
  SystemBackChevron,
  Text,
  Toggle,
} from "@adamexu/glass";
import { Bell, Moon, Palette, Shield, SlidersHorizontal, Sun, Type } from "lucide-react";
import { useCallback, useState } from "react";
import { Device } from "../ui/Device";
import { SectionHead } from "../ui/SectionHead";

type Route = "appearance" | "notifications" | "privacy" | "text";

const TITLES: Record<Route, string> = { appearance: "Appearance", notifications: "Notifications", privacy: "Privacy", text: "Text Size" };

function Detail({ route }: { route: Route }) {
  const [size, setSize] = useState(17);
  return (
    <Form>
      <Section header="Display" footer="Changes apply to this demo only.">
        <Picker title="Mode" options={["Light", "Dark", "Auto"]} defaultSelection="Auto" pickerStyle="segmented" />
        <Toggle defaultOn>
          <Text>Bold text</Text>
        </Toggle>
        <Stepper value={size} onChange={setSize} in={[12, 28]}>
          <Text>Text size: {size}</Text>
        </Stepper>
      </Section>
      <Section header="Contrast">
        <Slider aria-label="Contrast" defaultValue={0.4} minimumValueLabel={<Sun size={20} />} maximumValueLabel={<Moon size={20} />} />
        <LabeledContent title="Page" value={TITLES[route]} />
      </Section>
    </Form>
  );
}

export function NavListDemo() {
  const destination = useCallback(
    (value: unknown) =>
      pickerDestination(value) ?? (
        <NavigationPage title={TITLES[value as Route]} titleDisplayMode="inline">
          <Detail route={value as Route} />
        </NavigationPage>
      ),
    [],
  );
  return (
    <section className="section" aria-labelledby="nav-title">
      <div className="wrap split split--reverse">
        <div>
          <SectionHead id="nav-title" index="05" kicker="Navigation and lists" title="Push, swipe back, scroll under the bar.">
            <p>
              NavigationStack slides pages over a dimmed, parallaxed parent and morphs the toolbar capsules between them. Large titles hand over to the inline
              title as they pass under the bar. Swipe from anywhere on a pushed page to go back.
            </p>
          </SectionHead>
          <ul className="ticks">
            <li>List and Form in every iOS style, swipe actions, edit mode</li>
            <li>Toolbar items, menus in the bar, navigation pickers</li>
            <li>Rows press after 190 ms held still, just like the real thing</li>
          </ul>
        </div>
        <Device idiom="phone" className="device--nav">
          <NavigationStack
            idiom="phone"
            backIcon={SystemBackChevron}
            inlineTitleOffset={-1}
            destination={destination as never}
            root={
              <NavigationPage title="Settings">
                <List>
                  <Section>
                    <NavigationLink value="appearance">
                      <Label title="Appearance" icon={<Palette size={20} />} />
                    </NavigationLink>
                    <NavigationLink value="text">
                      <Label title="Text Size" icon={<Type size={20} />} />
                    </NavigationLink>
                    <NavigationLink value="notifications">
                      <Label title="Notifications" icon={<Bell size={20} />} />
                    </NavigationLink>
                  </Section>
                  <Section header="Device">
                    <Picker title="Accent" options={["Orange", "Blue", "Green", "Graphite"]} defaultSelection="Orange" pickerStyle="navigationLink" />
                    <Toggle defaultOn>
                      <Text>Reduce motion</Text>
                    </Toggle>
                    <Toggle>
                      <Text>Low power</Text>
                    </Toggle>
                    <NavigationLink value="privacy">
                      <Label title="Privacy" icon={<Shield size={20} />} />
                    </NavigationLink>
                  </Section>
                  <Section header="About" footer="Scroll this list: the large title hands over to the bar.">
                    <LabeledContent title="Model" value="Demo" />
                    <LabeledContent title="Glass" value="0.1.0" />
                    <NavigationLink value="appearance">
                      <Label title="Advanced" icon={<SlidersHorizontal size={20} />} />
                    </NavigationLink>
                    {Array.from({ length: 6 }, (_, i) => (
                      <LabeledContent key={i} title={`Setting ${i + 1}`} value={i % 2 ? "On" : "Off"} />
                    ))}
                  </Section>
                </List>
              </NavigationPage>
            }
          />
        </Device>
      </div>
    </section>
  );
}

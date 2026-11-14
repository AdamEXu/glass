"use client";

import { Form, GlassSurface, Label, LabeledContent, List, NavigationLink, NavigationPage, NavigationPicker, NavigationStack, Section, SegmentedControl, Slider, Stepper, Switch, ToolbarItem } from "@adamexu/glass";
import { Bell, Moon, Palette, Shield, SlidersHorizontal, Sun, Type } from "lucide-react";
import { useRef, useState } from "react";
import { SectionHead } from "../ui/SectionHead";
import { useNear } from "../ui/useNear";

type Route = "appearance" | "notifications" | "privacy" | "text";

const TITLES: Record<Route, string> = { appearance: "Appearance", notifications: "Notifications", privacy: "Privacy", text: "Text Size" };

function Detail({ route }: { route: Route }) {
  const [size, setSize] = useState(17);
  return (
    <NavigationPage title={TITLES[route]} titleDisplayMode="inline" toolbar={<ToolbarItem role="confirm" />}>
      <Form>
        <Section header="Display" footer="Changes apply to this demo only.">
          <SegmentedControl
            aria-label="Mode"
            defaultValue="auto"
            items={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "auto", label: "Auto" },
            ]}
          />
          <Switch defaultChecked>Bold text</Switch>
          <Stepper label={`Text size: ${size}`} value={size} onValueChange={setSize} min={12} max={28} />
        </Section>
        <Section header="Contrast">
          <Slider aria-label="Contrast" defaultValue={0.4} minLabel={<Sun size={16} />} maxLabel={<Moon size={16} />} />
          <LabeledContent label="Version" value="0.1.0" />
        </Section>
      </Form>
    </NavigationPage>
  );
}

export function NavListDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const near = useNear(frame);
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
        <GlassSurface rigid ref={frame} className="device device--phone device--nav">
          {near ? (
            <NavigationStack<Route> destination={(route) => <Detail route={route} />} aria-label="Settings demo">
              <NavigationPage title="Settings">
                <List>
                  <Section>
                    <NavigationLink value="appearance">
                      <Label icon={<Palette />}>Appearance</Label>
                    </NavigationLink>
                    <NavigationLink value="text">
                      <Label icon={<Type />}>Text Size</Label>
                    </NavigationLink>
                    <NavigationLink value="notifications">
                      <Label icon={<Bell />}>Notifications</Label>
                    </NavigationLink>
                  </Section>
                  <Section header="Device">
                    <NavigationPicker
                      key="accent"
                      label="Accent"
                      options={[
                        { value: "orange", label: "Orange" },
                        { value: "blue", label: "Blue" },
                        { value: "green", label: "Green" },
                        { value: "graphite", label: "Graphite" },
                      ]}
                      defaultValue="orange"
                    />
                    <Switch key="motion" defaultChecked>Reduce motion</Switch>
                    <Switch key="power">Low power</Switch>
                    <NavigationLink key="privacy" value="privacy">
                      <Label icon={<Shield />}>Privacy</Label>
                    </NavigationLink>
                  </Section>
                  <Section header="About" footer="Scroll this list: the large title hands over to the bar.">
                    <LabeledContent key="model" label="Model" value="Demo" />
                    <LabeledContent key="glass" label="Glass" value="0.1.0" />
                    <NavigationLink key="advanced" value="appearance">
                      <Label icon={<SlidersHorizontal />}>Advanced</Label>
                    </NavigationLink>
                    {Array.from({ length: 6 }, (_, i) => (
                      <LabeledContent key={`setting-${i}`} label={`Setting ${i + 1}`} value={i % 2 ? "On" : "Off"} />
                    ))}
                  </Section>
                </List>
              </NavigationPage>
            </NavigationStack>
          ) : (
            <div className="phone-page">
              <h3 className="phone-page__title">Settings</h3>
            </div>
          )}
        </GlassSurface>
      </div>
    </section>
  );
}

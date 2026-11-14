"use client";

import { Bluetooth, Copy, Plus, Share, Sun, SunDim, Trash2, Volume, Volume2, Wifi } from "lucide-react";
import { useState } from "react";
import { Button } from "@adamexu/glass";
import { Link } from "@adamexu/glass";
import { Stepper } from "@adamexu/glass";
import { Label, List, Section, Text } from "@adamexu/glass";
import { Menu, MenuButton, MenuDivider } from "@adamexu/glass";
import { NavigationPage, NavigationStack, SystemBackChevron, ToolbarItem } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";
import { useDevice } from "./device";

const noop = () => {};
/** `icon("plus")`: 20 pt here, where a bar's own icons are 24. */
const AddIcon = (props: { "aria-hidden"?: boolean }) => <Plus {...props} size={20} strokeWidth={2} />;

/** ControlsView.swift. */
export function ControlsView() {
  const device = useDevice();
  const [wifi, setWifi] = useState(true);
  const [bluetooth, setBluetooth] = useState(false);
  const [volume, setVolume] = useState(0.6);
  const [brightness, setBrightness] = useState(5);
  const [quantity, setQuantity] = useState(1);
  return (
    <NavigationStack
      idiom={device.tabs}
      metrics={device.metrics}
      tabBar={device.tabBar}
      backIcon={SystemBackChevron}
      inlineTitleOffset={-1}
      root={
        <NavigationPage title="Controls" toolbar={<ToolbarItem placement="topBarTrailing" title="Add" icon={AddIcon} onAction={noop} />}>
          {/* `.font(.custom("Inter-Regular", ...))` on the List: it reaches the headers. */}
          <List headerWeight={400}>
            <Section header="Toggle">
              <Toggle isOn={wifi} onChange={setWifi} idiom={device.tabs}>
                <Label title="Wi-Fi" icon={<Wifi size={20} />} />
              </Toggle>
              <Toggle isOn={bluetooth} onChange={setBluetooth} idiom={device.tabs}>
                <Label title="Bluetooth" icon={<Bluetooth size={20} />} />
              </Toggle>
            </Section>
            <Section header="Slider">
              <Slider value={volume} onChange={setVolume} label="Volume" aria-label="Volume" idiom={device.tabs} minimumValueLabel={<Volume size={20} />} maximumValueLabel={<Volume2 size={20} />} />
              <Slider value={brightness} onChange={setBrightness} in={[0, 10]} step={1} label="Brightness" aria-label="Brightness" idiom={device.tabs} minimumValueLabel={<SunDim size={20} />} maximumValueLabel={<Sun size={20} />} />
            </Section>
            <Section header="Stepper">
              <Stepper value={quantity} onChange={setQuantity} in={[0, 10]}>
                <Text>Quantity: {quantity}</Text>
              </Stepper>
            </Section>
            <Section header="Buttons">
              <Button buttonStyle="plain" onClick={noop}>Plain</Button>
              <Button buttonStyle="bordered" onClick={noop}>Bordered</Button>
              <Button buttonStyle="borderedProminent" onClick={noop}>Bordered Prominent</Button>
              <Button buttonStyle="glass" onClick={noop}>Glass</Button>
              <Button buttonStyle="glassProminent" onClick={noop}>Glass Prominent</Button>
              <Button buttonStyle="glass" role="destructive" onClick={noop}>
                <Label title="Delete" icon={<Trash2 size={20} />} />
              </Button>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Button buttonStyle="glass" borderShape="circle" icon={Plus} aria-label="Add" onClick={noop} />
                <Button buttonStyle="glassProminent" controlSize="large" onClick={noop}>Large</Button>
                {/* (The List's `.font` reaches it: 17, not a small control's 15.) */}
                <Button buttonStyle="bordered" controlSize="small" font={17} onClick={noop}>Small</Button>
              </div>
            </Section>
            <Section header="Menu">
              <Menu buttonStyle="none" label={<span style={{ color: "var(--list-accent)" }}>Options</span>}>
                <MenuButton title="Copy" icon={<Copy size={20} />} action={noop} />
                <MenuButton title="Share" icon={<Share size={20} />} action={noop} />
                <MenuDivider />
                <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={noop} />
              </Menu>
            </Section>
            <Section header="Link">
              <Link destination="https://developer.apple.com/documentation/technologyoverviews/liquid-glass">
                <Text>Liquid Glass Documentation</Text>
              </Link>
            </Section>
          </List>
        </NavigationPage>
      }
    />
  );
}

"use client";

import {
  Button,
  ColorPicker,
  DatePicker,
  Form,
  Gauge,
  Label,
  Link,
  Picker,
  ProgressView,
  SecureField,
  Section,
  SegmentedPicker,
  Slider,
  Stepper,
  Text,
  TextField,
  Toggle,
} from "@adamexu/glass";
import { Bell, Heart, LayoutGrid, List as ListIcon, Plus, Share, Sun, SunDim, Wifi } from "lucide-react";
import { type ReactNode, useState } from "react";
import { GITHUB_URL } from "../config";
import { SectionHead } from "../ui/SectionHead";

function Card({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`card ${className ?? ""}`}>
      <div className="card__body">
        <div data-snap className="card__content">
          {children}
        </div>
      </div>
      <div className="card__foot">
        <span>{title}</span>
        {note ? <span className="mono">{note}</span> : null}
      </div>
    </div>
  );
}

const SIZES = ["Extra small", "Small", "Medium", "Large", "Extra large"];

function Pickers() {
  const [date, setDate] = useState(() => new Date(2026, 10, 14, 10, 30));
  const [color, setColor] = useState("#ff5a1f");
  return (
    <div className="pickers">
      <Form aria-label="Pickers">
        <Section>
          <DatePicker selection={date} onChange={setDate} locale="en-US">
            <Text>Starts</Text>
          </DatePicker>
          <DatePicker selection={date} onChange={setDate} displayedComponents="date" locale="en-US">
            <Text>Day</Text>
          </DatePicker>
          <ColorPicker selection={color} onChange={setColor}>
            <Text>Colour</Text>
          </ColorPicker>
          <Picker title="Size" options={SIZES} defaultSelection="Medium" pickerStyle="menu" />
        </Section>
        <Section>
          <Picker title="Size" options={SIZES} defaultSelection="Medium" pickerStyle="wheel" />
        </Section>
      </Form>
    </div>
  );
}

export function Gallery() {
  const [guests, setGuests] = useState(3);
  const [brightness, setBrightness] = useState(0.62);
  const [view, setView] = useState("grid");
  return (
    <section className="section" aria-labelledby="gallery-title" id="controls">
      <div className="wrap">
        <SectionHead id="gallery-title" index="03" kicker="Controls" title="Every control, the way it moves.">
          <p>
            Press a switch and its thumb lifts into a lens. Flick a slider past its end and it rubber-bands. Each one is a real form control with keyboard
            support, and each was fitted frame by frame.
          </p>
        </SectionHead>
        <div className="gallery">
          <Card title="Button" note="6 styles, 5 sizes" className="card--wide card--buttons">
            <div className="row">
              <Button buttonStyle="glassProminent" tint="#ff5a1f">
                Continue
              </Button>
              <Button buttonStyle="glass">Cancel</Button>
              <Button buttonStyle="glass" borderShape="circle" icon={Heart} aria-label="Like" />
              <Button buttonStyle="glass" borderShape="circle" icon={Share} aria-label="Share" />
            </div>
            <div className="row">
              <Button buttonStyle="borderedProminent">Bordered</Button>
              <Button buttonStyle="bordered">Secondary</Button>
              <Button buttonStyle="borderless" icon={Plus}>
                Add
              </Button>
              <Button buttonStyle="bordered" role="destructive">
                Delete
              </Button>
            </div>
          </Card>
          <Card title="Toggle" note="isOn, onChange">
            <div className="stack">
              <Toggle defaultOn>
                <Label title="Wi-Fi" icon={<Wifi size={20} />} />
              </Toggle>
              <Toggle>
                <Label title="Notifications" icon={<Bell size={20} />} />
              </Toggle>
              <Toggle defaultOn tint="#ff5a1f">
                <Label title="Tinted" icon={<Sun size={20} />} />
              </Toggle>
            </div>
          </Card>
          <Card title="Slider" note="ticks, value labels">
            <div className="stack">
              <Slider
                aria-label="Brightness"
                value={brightness}
                onChange={setBrightness}
                minimumValueLabel={<SunDim size={20} />}
                maximumValueLabel={<Sun size={20} />}
              />
              <Slider aria-label="Size" defaultValue={2} in={[0, 4]} step={1} tint="#ff5a1f" />
            </div>
          </Card>
          <Card title="Segmented picker" note="text or icons">
            <div className="stack">
              <SegmentedPicker
                aria-label="Range"
                defaultSelection="week"
                segments={[
                  { value: "day", label: "Day" },
                  { value: "week", label: "Week" },
                  { value: "month", label: "Month" },
                  { value: "year", label: "Year" },
                ]}
              />
              <SegmentedPicker
                aria-label="View"
                fixed
                selection={view}
                onChange={setView}
                segments={[
                  { value: "grid", icon: <LayoutGrid size={17} strokeWidth={2} />, "aria-label": "Grid" },
                  { value: "list", icon: <ListIcon size={17} strokeWidth={2} />, "aria-label": "List" },
                ]}
              />
            </div>
          </Card>
          <Card title="Stepper, progress, gauge" note="flat, as on iOS">
            <div className="stack">
              <Stepper value={guests} onChange={setGuests} in={[1, 12]}>
                <Text>Guests: {guests}</Text>
              </Stepper>
              <ProgressView value={guests / 12} currentValueLabel={`${guests} of 12`}>
                Seats taken
              </ProgressView>
              <div className="row row--gauges">
                <Gauge value={guests / 12} gaugeStyle="accessoryCircularCapacity" aria-label="Guests">
                  {guests}
                </Gauge>
                <Gauge
                  value={brightness}
                  gaugeStyle="accessoryCircular"
                  tint={["#2b55ff", "#18b56b", "#ffcf33", "#ff5a1f"]}
                  currentValueLabel={Math.round(brightness * 100)}
                >
                  Lux
                </Gauge>
                <ProgressView aria-label="Loading" />
                <Link destination={GITHUB_URL}>A link</Link>
              </div>
            </div>
          </Card>
          <Card title="Text fields" note="real inputs, glass edit menu">
            <div className="stack">
              <TextField title="Name" textFieldStyle="roundedBorder" autoComplete="off" />
              <SecureField title="Password" textFieldStyle="roundedBorder" autoComplete="off" />
              <TextField title="A note that grows" textFieldStyle="roundedBorder" axis="vertical" lineLimit={[2, 4]} />
            </div>
          </Card>
          <Card title="Pickers" note="date, colour, menu, wheel" className="card--wide card--pickers">
            <Pickers />
          </Card>
        </div>
      </div>
    </section>
  );
}

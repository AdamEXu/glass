"use client";

import { Button, Gauge, GlassSurface, Link, ProgressView, SegmentedControl, Slider, Stepper, Switch } from "@adamexu/glass";
import { Bell, CalendarDays, Heart, LayoutGrid, List as ListIcon, Plus, Share, Sun, SunDim, TextCursorInput, Wifi } from "lucide-react";
import { type ReactNode, useState } from "react";
import { SectionHead } from "../ui/SectionHead";

function Card({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`card ${className ?? ""}`}>
      <div className="card__body">{children}</div>
      <div className="card__foot">
        <span>{title}</span>
        {note ? <span className="mono">{note}</span> : null}
      </div>
    </div>
  );
}

function Slot({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="card card--slot">
      <div className="card__body">
        <span className="slot__icon">{icon}</span>
        <p>{children}</p>
      </div>
      <div className="card__foot">
        <span>{title}</span>
        <span className="mono">next</span>
      </div>
    </div>
  );
}

export function Gallery() {
  const [steps, setSteps] = useState(3);
  const [volume, setVolume] = useState(0.62);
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
        <GlassSurface rigid className="gallery">
          <Card title="Button" note="6 variants, 5 sizes" className="card--wide card--buttons">
            <div className="row">
              <Button variant="glassProminent" tint="#ff5a1f">
                Continue
              </Button>
              <Button variant="glass">Cancel</Button>
              <Button variant="glass" shape="circle" icon={<Heart size={18} strokeWidth={2.25} />} aria-label="Like" />
              <Button variant="glass" shape="circle" icon={<Share size={18} strokeWidth={2.25} />} aria-label="Share" />
            </div>
            <div className="row">
              <Button variant="borderedProminent">Bordered</Button>
              <Button variant="bordered">Secondary</Button>
              <Button variant="borderless" icon={<Plus size={18} strokeWidth={2.25} />}>
                Add
              </Button>
              <Button variant="bordered" destructive>
                Delete
              </Button>
            </div>
          </Card>
          <Card title="Switch" note="checked, onCheckedChange">
            <div className="stack">
              <Switch defaultChecked>
                <span className="inline-label">
                  <Wifi size={18} strokeWidth={2} /> Wi-Fi
                </span>
              </Switch>
              <Switch>
                <span className="inline-label">
                  <Bell size={18} strokeWidth={2} /> Notifications
                </span>
              </Switch>
              <Switch defaultChecked tint="#ff5a1f">
                <span className="inline-label">
                  <Sun size={18} strokeWidth={2} /> Tinted
                </span>
              </Switch>
            </div>
          </Card>
          <Card title="Slider" note="ticks, min and max labels">
            <div className="stack">
              <Slider aria-label="Brightness" value={volume} onValueChange={setVolume} minLabel={<SunDim size={18} />} maxLabel={<Sun size={18} />} />
              <Slider aria-label="Size" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} tint="#ff5a1f" />
            </div>
          </Card>
          <Card title="Segmented control" note="text or icons">
            <div className="stack">
              <SegmentedControl
                aria-label="Range"
                defaultValue="week"
                items={[
                  { value: "day", label: "Day" },
                  { value: "week", label: "Week" },
                  { value: "month", label: "Month" },
                  { value: "year", label: "Year" },
                ]}
              />
              <SegmentedControl
                aria-label="View"
                hug
                value={view}
                onValueChange={setView}
                items={[
                  { value: "grid", icon: <LayoutGrid size={17} strokeWidth={2.25} />, "aria-label": "Grid" },
                  { value: "list", icon: <ListIcon size={17} strokeWidth={2.25} />, "aria-label": "List" },
                ]}
              />
            </div>
          </Card>
          <Card title="Stepper, progress, gauge" note="flat, as on iOS">
            <div className="stack">
              <Stepper label={`Guests: ${steps}`} value={steps} onValueChange={setSteps} min={1} max={12} />
              <ProgressView value={steps / 12} label="Seats taken" currentValueLabel={`${steps} of 12`} />
              <div className="row row--gauges">
                <Gauge value={steps / 12} variant="accessoryCircularCapacity" label={`${steps}`} aria-label="Guests gauge" />
                <Gauge value={volume} variant="accessoryCircular" tint={["#2b55ff", "#18b56b", "#ffcf33", "#ff5a1f"]} label="Lux" currentValueLabel={Math.round(volume * 100)} />
                <ProgressView aria-label="Loading" />
                <Link href="#controls">A link</Link>
              </div>
            </div>
          </Card>
          <Slot title="Text fields" icon={<TextCursorInput size={22} strokeWidth={2} />}>
            TextField, SecureField and TextEditor, with the caret, selection and edit menu. Landing in the next release.
          </Slot>
          <Slot title="Pickers" icon={<CalendarDays size={22} strokeWidth={2} />}>
            DatePicker, ColorPicker and the navigation picker, with the wheel and calendar. Landing in the next release.
          </Slot>
        </GlassSurface>
      </div>
    </section>
  );
}

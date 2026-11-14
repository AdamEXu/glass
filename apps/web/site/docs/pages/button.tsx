"use client";

import { Button } from "@adamexu/glass";
import { Heart, Plus, Star, Trash2 } from "lucide-react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";

export default function ButtonDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Button"
        summary="SwiftUI's Button in the system styles, as a real <button>. The glass styles are interactive glass: they scale, glow under the finger and spring back. The others are flat fills that fade while pressed."
        importLine={`import { Button } from "@adamexu/glass";`}
      />

      <h2>Styles</h2>
      <p>
        <code>buttonStyle</code> is SwiftUI&apos;s <code>.buttonStyle(_:)</code>. Its default, <code>automatic</code>, draws <code>borderless</code>, as on iOS outside
        lists and toolbars.
      </p>
      <Example
        code={`<Button buttonStyle="glassProminent">Glass Prominent</Button>
<Button buttonStyle="glass">Glass</Button>
<Button buttonStyle="borderedProminent">Bordered Prominent</Button>
<Button buttonStyle="bordered">Bordered</Button>
<Button buttonStyle="borderless">Borderless</Button>
<Button buttonStyle="plain">Plain</Button>`}
      >
        <div className="example__row">
          <Button buttonStyle="glassProminent">Glass Prominent</Button>
          <Button buttonStyle="glass">Glass</Button>
          <Button buttonStyle="borderedProminent">Bordered Prominent</Button>
          <Button buttonStyle="bordered">Bordered</Button>
          <Button buttonStyle="borderless">Borderless</Button>
          <Button buttonStyle="plain">Plain</Button>
        </div>
      </Example>

      <h2>Icons, sizes and shapes</h2>
      <p>
        <code>icon</code> takes a Lucide icon component, drawn before the title at 1.2 times the font size. In a circle the prominent and bordered styles show the
        icon alone; <code>labelStyle=&quot;iconOnly&quot;</code> does it anywhere and makes the title the accessible name.
      </p>
      <Example
        code={`<Button buttonStyle="glass" icon={Heart}>Favorite</Button>
<Button buttonStyle="glass" borderShape="circle" icon={Plus} aria-label="Add" />
<Button buttonStyle="glassProminent" controlSize="large">Large</Button>
<Button buttonStyle="bordered" controlSize="small">Small</Button>
<Button buttonStyle="borderedProminent" controlSize="large" borderShape="roundedRectangle">Rounded</Button>
<Button buttonStyle="glassProminent" controlSize="large" borderShape="circle" icon={Star} labelStyle="iconOnly">Star</Button>`}
      >
        <div className="example__row">
          <Button buttonStyle="glass" icon={Heart}>
            Favorite
          </Button>
          <Button buttonStyle="glass" borderShape="circle" icon={Plus} aria-label="Add" />
          <Button buttonStyle="glassProminent" controlSize="large">
            Large
          </Button>
          <Button buttonStyle="bordered" controlSize="small">
            Small
          </Button>
          <Button buttonStyle="borderedProminent" controlSize="large" borderShape="roundedRectangle">
            Rounded
          </Button>
          <Button buttonStyle="glassProminent" controlSize="large" borderShape="circle" icon={Star} labelStyle="iconOnly">
            Star
          </Button>
        </div>
      </Example>

      <h2>Roles, tint and clear glass</h2>
      <p>
        <code>role=&quot;destructive&quot;</code> makes the accent the system red, so a bordered label or a prominent fill turns red; a glass label stays primary, as on iOS. <code>tint</code> takes any CSS colour; prominent labels stay white, so pick a dark enough
        tint. <code>glass=&quot;clear&quot;</code> is the clearer glass of <code>.glass(.clear)</code>, for over photos and video.
      </p>
      <Example
        code={`<Button buttonStyle="bordered" role="destructive" icon={Trash2}>Delete</Button>
<Button buttonStyle="glassProminent" tint="#ff5a1f">Tinted</Button>
<Button buttonStyle="bordered" tint="#ff5a1f">Tinted</Button>
<Button buttonStyle="glass" glass="clear">Clear</Button>
<Button buttonStyle="glass" disabled>Disabled</Button>`}
      >
        <div className="example__row">
          <Button buttonStyle="bordered" role="destructive" icon={Trash2}>
            Delete
          </Button>
          <Button buttonStyle="glassProminent" tint="#ff5a1f">
            Tinted
          </Button>
          <Button buttonStyle="bordered" tint="#ff5a1f">
            Tinted
          </Button>
          <Button buttonStyle="glass" glass="clear">
            Clear
          </Button>
          <Button buttonStyle="glass" disabled>
            Disabled
          </Button>
        </div>
      </Example>

      <h2>Props</h2>
      <PropsTable
        rows={[
          { name: "buttonStyle", type: '"automatic" | "glass" | "glassProminent" | "bordered" | "borderedProminent" | "borderless" | "plain"', default: '"automatic"', description: "SwiftUI .buttonStyle(_:). automatic draws borderless." },
          { name: "glass", type: '"regular" | "clear"', default: '"regular"', description: "The glass style's variant: .glass(.clear). Only for buttonStyle=\"glass\"." },
          { name: "controlSize", type: '"mini" | "small" | "regular" | "large" | "extraLarge"', default: '"regular"', description: "SwiftUI .controlSize(_:)." },
          { name: "borderShape", type: '"automatic" | "capsule" | "circle" | "roundedRectangle" | { roundedRectangle: number }', default: '"automatic"', description: "SwiftUI .buttonBorderShape(_:). { roundedRectangle: r } is .roundedRectangle(radius: r)." },
          { name: "role", type: '"destructive" | "cancel" | "close" | "confirm"', description: "SwiftUI Button(role:). destructive makes the accent the system red (a glass label stays primary)." },
          { name: "tint", type: "string", description: "SwiftUI .tint(_:): any CSS colour." },
          { name: "icon", type: "ComponentType (a Lucide icon)", description: "The Label's icon, drawn at round(1.2 x font size) before the title." },
          { name: "labelStyle", type: '"automatic" | "titleAndIcon" | "titleOnly" | "iconOnly"', default: '"automatic"', description: "SwiftUI .labelStyle(_:). With iconOnly a string title becomes the aria-label." },
          { name: "font", type: "number", description: "The label's size in pt, whatever the control size (padding keeps to the control size)." },
          { name: "children", type: "ReactNode", description: "The title." },
          { name: "disabled", type: "boolean", default: "false", description: "SwiftUI .disabled(_:)." },
          { name: "...rest", type: "ButtonHTMLAttributes", description: "type, onClick, form props, aria-*. className and style go on the outer box." },
        ]}
      />

      <h2>Behaviour</h2>
      <p>
        A click only counts if the finger lifts within reach of the button, as on iOS: drag well off it and let go to cancel. Space and Enter press it from the
        keyboard.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          [".buttonStyle(.glass) / .glassProminent", '<Button buttonStyle="glass"> / "glassProminent"'],
          [".buttonStyle(.glass(.clear))", '<Button buttonStyle="glass" glass="clear">'],
          [".controlSize(.large)", 'controlSize="large"'],
          [".buttonBorderShape(.circle)", 'borderShape="circle"'],
          ["Button(role: .destructive)", 'role="destructive"'],
          ['Button("Add", systemImage:)', '<Button icon={Plus}>Add</Button>'],
          [".labelStyle(.iconOnly)", 'labelStyle="iconOnly"'],
          [".tint(.orange)", 'tint="orange"'],
        ]}
      />
    </article>
  );
}

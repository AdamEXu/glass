# @adamexu/glass public API (v0.1 contract)

This is the frozen contract the v0.1 work builds against. Anything not listed here is internal. Changing this file is an API change: do it on purpose and in the same commit as the code.

```ts
import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, GlassContainer, GlassSurface, GlassGroup, isGlassSupported, Button, Switch, Slider, SegmentedControl } from "@adamexu/glass";
```

Every component is a client component (`"use client"`). Sizes are CSS px, which the library treats as iOS points.

## Support

Chromium browsers: Chrome, Edge, Android Chrome, Electron. In other browsers the library renders a frosted CSS fallback with the same layout and press behaviour (detection by Chromium UA brands, see `isGlassSupported`).

- The server render and the hydrating render draw no glass (same box and content); glass, or its fallback, draws right after hydration, so markup always matches.
- `prefers-reduced-transparency: reduce`: glass draws as an opaque material in every browser.
- `prefers-reduced-motion: reduce`: presses neither scale nor lean (the light stays), and containers apply changes at once. Controls settle at once: a switch flips on the lift, a slider's thumb follows the finger without lifting, a segmented control selects on the lift.
- Controls draw their lifted thumb as glass only in Chromium; elsewhere it is frosted (`fallback="frost"`) or stays solid (reduced transparency, `fallback="none"`).

## GlassProvider

```tsx
<GlassProvider
  scheme?: "system" | "light" | "dark"        // default "system"
  tintAmount?: number                          // 0 (clear) .. 1 (tinted), default 0.5 (iOS's default)
  idiom?: "auto" | "phone" | "pad"            // default "auto": a window under 668 px wide is a phone
  fallback?: "frost" | "none"                 // non-Chromium rendering, default "frost"; "none" keeps layout, content and press, draws no material
  workerUrl?: string                           // serve the map worker from a URL instead of an inline Blob (strict CSP)
>
```

Glass outside any provider uses the defaults.

## Glass

```tsx
<Glass
  variant?: "regular" | "clear"               // default "regular"
  tint?: string                                // any CSS colour
  interactive?: boolean                        // press: scale, lean after the finger, light
  shape?: "capsule" | "circle" | { radius: number; corners?: "continuous" | "circular" }   // default "capsule", corners default "continuous"
  width?: number                               // explicit size; without it the element's laid-out size is measured (and not written back)
  height?: number
  moving?: boolean                             // glass that moves or scales every frame: fixed margins, whole maps
  // inside a GlassContainer only:
  glassId?: string                             // matches this glass across changes, for morphs
  union?: string                               // glass of one union id is drawn as one shape over their frames
  transition?: "matchedGeometry" | "materialize" | "identity"
  ref?: Ref<HTMLDivElement>
  {...HTMLAttributes<HTMLDivElement>}          // className, style, handlers, aria-*, ...
>
  {children}
</Glass>
```

## GlassContainer

```tsx
<GlassContainer
  spacing?: number                             // merge distance, default 8
  animation?: "default" | "smooth" | "snappy" | "bouncy" | { response: number; dampingFraction: number } | { linear: number } | null
  draggable?: boolean                          // experimental: members moved directly every frame
  className?: string
  style?: CSSProperties
>
  <Glass glassId="a" /> <Glass glassId="b" union="u" transition="materialize" />
</GlassContainer>
```

Members draw as one piece of glass, merging where they come within `spacing` of each other, and morph along `animation` when they move, change shape, appear or leave (`null`: changes are instant).

## GlassSurface

```tsx
<GlassSurface rigid?: boolean ref?: Ref<HTMLDivElement> {...HTMLAttributes<HTMLDivElement>}>
```

A region whose glass is drawn once at rest and scrolls with the page at no per-frame cost (a list, a settings page). `rigid`: the backdrop is inside the surface and scrolls with it, so it need not be a flat colour.

## GlassGroup

```tsx
<GlassGroup className? style?>
```

Plain glass inside shares filters while the page scrolls (one stack per band instead of one per glass). Nothing merges and every glass keeps its own material.

## isGlassSupported

```ts
isGlassSupported(): boolean   // true in Chromium browsers; false on the server and elsewhere
```

## Button

```tsx
<Button
  variant?: "glass" | "glassProminent" | "bordered" | "borderedProminent" | "borderless" | "plain"   // default "glass"
  size?: "mini" | "small" | "regular" | "large" | "extraLarge"                                       // default "regular"
  shape?: "automatic" | "capsule" | "circle" | { radius: number }
  tint?: string
  destructive?: boolean
  icon?: ReactNode                             // drawn at round(1.2 x font size); no label: icon only (give it aria-label)
  {...ButtonHTMLAttributes<HTMLButtonElement>}   // type, disabled, onClick, form props, aria-*; className and style go on the outer box
>
  {label}
</Button>
```

## Switch

```tsx
<Switch
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  tint?: string
  disabled?: boolean
  name?: string                                // submits "on" in a form when checked
  {...aria-* props, id, className, style}      // id and aria-* go on the role="switch" button; label it with aria-label or aria-labelledby
/>
```

## Slider

```tsx
<Slider
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void      // every change while dragging
  onValueCommit?: (value: number) => void      // once per gesture: after the finger lifts and a throw has come to rest; each keyboard step
  min?: number                                 // default 0
  max?: number                                 // default 1
  step?: number
  ticks?: number[]                             // marks at these values, which the thumb snaps to
  neutralValue?: number                        // the fill starts here
  tint?: string
  thumbHidden?: boolean
  disabled?: boolean
  name?: string                                // a hidden input holding the value
  {...aria-* props, id, className, style}      // id and aria-* (aria-label, aria-valuetext) go on the role="slider" element
/>
```

## SegmentedControl

```tsx
<SegmentedControl<T extends string>
  items: { value: T; label?: string; icon?: ReactNode; disabled?: boolean; "aria-label"?: string }[]
  value?: T
  defaultValue?: T
  onValueChange?: (value: T) => void           // after the lift that changes it, never mid-drag
  size?: "mini" | "small" | "regular" | "large" | "extraLarge"   // mini..regular 32 px tall, large and extraLarge 49
  hug?: boolean                                // as wide as the labels need instead of the space offered
  disabled?: boolean
  name?: string                                // a hidden input holding the value
  {...aria-* props, id, className, style}      // on the role="radiogroup" element
/>
```

## CSS

- `@adamexu/glass/styles.css` holds every style the library needs. Import it once.
- Fonts are not bundled: text inside glass uses `var(--glass-font, Inter, system-ui, sans-serif)`.
- `--glass-alpha` (0..1) on a glass element fades its layers without creating a backdrop root.

## SwiftUI mapping

| SwiftUI | @adamexu/glass |
| --- | --- |
| `.glassEffect(.regular, in: .capsule)` | `<Glass>` |
| `.glassEffect(.clear.tint(c).interactive(), in: .circle)` | `<Glass variant="clear" tint={c} interactive shape="circle">` |
| `.glassEffect(in: .rect(cornerRadius: 16))` | `<Glass shape={{ radius: 16 }}>` |
| `GlassEffectContainer(spacing: 20)` | `<GlassContainer spacing={20}>` |
| `.glassEffectID(id, in: ns)` | `glassId={id}` |
| `.glassEffectUnion(id:namespace:)` | `union={id}` |
| `.glassEffectTransition(.materialize)` | `transition="materialize"` |
| `Toggle(isOn:)` | `<Switch checked onCheckedChange>` |
| `Slider(value:in:step:)` | `<Slider value min max step>` |
| `Picker(...).pickerStyle(.segmented)` | `<SegmentedControl items value onValueChange>` |
| `.buttonStyle(.glass)` / `.glassProminent` | `<Button variant="glass">` / `"glassProminent"` |
| `.controlSize(.large)` | `size="large"` |
| Settings > Liquid Glass > Tint Amount | `<GlassProvider tintAmount>` |

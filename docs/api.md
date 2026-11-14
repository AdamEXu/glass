# @adamexu/glass public API (v0.1 contract)

This is the frozen contract the v0.1 work builds against. Anything not listed here is internal. Changing this file is an API change: do it on purpose and in the same commit as the code.

```ts
import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, GlassContainer, GlassSurface, GlassGroup, isGlassSupported, Button, Switch, Slider, SegmentedControl, TabView, Tab, TabSection } from "@adamexu/glass";
```

Every component is a client component (`"use client"`). Sizes are CSS px, which the library treats as iOS points.

## Support

Chromium browsers: Chrome, Edge, Android Chrome, Electron. In other browsers the library renders a frosted CSS fallback with the same layout and press behaviour (detection by Chromium UA brands, see `isGlassSupported`).

- The server render and the hydrating render draw no glass (same box and content); glass, or its fallback, draws right after hydration, so markup always matches.
- `prefers-reduced-transparency: reduce`: glass draws as an opaque material in every browser.
- `prefers-reduced-motion: reduce`: presses neither scale nor lean (the light stays), and containers apply changes at once.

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
  icon?: ReactNode
  {...ButtonHTMLAttributes<HTMLButtonElement>}   // type, disabled, onClick, form props, aria-*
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
  {...aria and id props}
/>
```

## Slider

```tsx
<Slider
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void      // every change while dragging
  onValueCommit?: (value: number) => void      // when the finger lifts
  min?: number                                 // default 0
  max?: number                                 // default 1
  step?: number
  ticks?: number[]                             // marks at these values, which the thumb snaps to
  neutralValue?: number                        // the fill starts here
  tint?: string
  thumbHidden?: boolean
  disabled?: boolean
  name?: string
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
  name?: string
/>
```

## TabView

```tsx
<TabView<T extends string | number>
  value?: T
  defaultValue?: T                             // default: the first tab
  onValueChange?: (value: T) => void           // a tap, a drag's lift-off, the keyboard, a More row
  variant?: "automatic" | "sidebarAdaptable" | "tabBarOnly"   // sidebarAdaptable: wide pad windows show a sidebar, the top bar a sidebar toggle
  minimizeBehavior?: "automatic" | "onScrollDown" | "onScrollUp" | "never"   // phone: the bar shrinks into the selected tab's circle while the content scrolls
  accessory?: ReactNode                        // phone: glass above the bar (a now-playing row), beside the minimized bar
  idiom?: "auto" | "phone" | "pad" | "duo"     // default "auto": the provider's idiom; "duo": the foldable layouts
  placement?: "automatic" | "sidebar" | "tabBar"   // duo with variant="sidebarAdaptable": "sidebar" floats a sidebar
  customizable?: boolean                       // pad: the sidebar's Edit, and holding a top-bar item to customize the bar
  sidebarFocused?: boolean                     // pad: the selected sidebar row as with keyboard focus (blue, default) or without (gray)
  safeAreaInsets?: Partial<{ top; left; bottom; right }>   // overrides env(safe-area-inset-*) per side
  icons?: Partial<TabViewIcons>                // the pad bars' glyphs (sidebar, hideSidebar, chevronLeft/Right/Down, done, lock) as 24-unit SVG content
  aria-label?: string                          // names the tablist
  className? style?
>
  <Tab<T>
    value: T
    label: string
    icon: ReactNode                            // 24 px, currentColor (Lucide icons fit)
    badge?: number | string                    // 0 and "" hide it
    role?: "search"                            // the search tab: its own circle on phones, the bar's trailing button on pads
    customizationId?: string
    customizationBehavior?: "automatic" | "reorderable" | "disabled"
    placement?: "automatic" | "pinned" | "sidebarOnly" | "optional"
    defaultVisibility?: "automatic" | "hidden"
    sidebarItem?: { onDelete?; thumbnail?; wraps?; locked?; fixedInSection? }
  >
    {content}
  </Tab>
  <TabSection label customizationId? placement?: "automatic" | "sidebarOnly">  <Tab /> ...  </TabSection>
</TabView>
```

The TabView fills its box; the selected tab's content fills it under the bar. The layout follows the idiom and the TabView's own size:

- phone: the floating bottom bar, items stacked (inline when the box is wider than tall); more than five tabs put the fifth and later under More, a list with its own back button.
- pad: a floating top bar from 668 px wide, a sidebar too with `variant="sidebarAdaptable"` in a landscape box over 1024 px wide (toggled from the bar); a narrower box keeps a bottom bar with the pad's spacing.
- duo: a vertical strip at the trailing edge, or a floating sidebar.

Press and drag across the bar to move the lens; a tab once shown keeps its state and scroll. The content's insets under the pad bars are set on the content as `--tab-view-inset-top|left|bottom|right`. The bars are one `role="tablist"` with arrow keys, Home and End; each panel is a `role="tabpanel"` labelled by its tab. Under reduced motion a new selection and the minimized bar settle at once; where glass does not render, the bars draw a flat selection and no lens.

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
| `TabView(selection:)` | `<TabView value onValueChange>` |
| `Tab("Home", systemImage: "house", value: 0)` | `<Tab value={0} label="Home" icon={<House />}>` |
| `Tab(role: .search)` | `<Tab role="search">` |
| `.badge(3)` | `badge={3}` |
| `TabSection("Albums")` | `<TabSection label="Albums">` |
| `.tabViewStyle(.sidebarAdaptable)` | `variant="sidebarAdaptable"` |
| `.tabBarMinimizeBehavior(.onScrollDown)` | `minimizeBehavior="onScrollDown"` |
| `.tabViewBottomAccessory { }` | `accessory={...}` |
| `.tabViewCustomization($c)` | `customizable` |
| `.tabPlacement(.sidebarOnly)` | `placement="sidebarOnly"` |
| `.defaultVisibility(.hidden, for: .tabBar)` | `defaultVisibility="hidden"` |
| `.defaultTabBarPlacement(.sidebar)` | `placement="sidebar"` (TabView, duo) |

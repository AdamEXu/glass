# @adamexu/glass public API (v0.1 contract)

This is the frozen contract the v0.1 work builds against. Anything not listed here is internal. Changing this file is an API change: do it on purpose and in the same commit as the code.

```ts
import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, GlassContainer, GlassSurface, GlassGroup, isGlassSupported, Button, Switch, Slider, SegmentedControl, Alert, ConfirmationDialog, Popover, Sheet, FullScreenCover, Menu, MenuItem, ContextMenu, MenuPicker, TabView, Tab, TabSection } from "@adamexu/glass";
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

## Presentations: shared behaviour

Alert, ConfirmationDialog, Popover, Sheet and FullScreenCover (and Menu) portal to `document.body`, take focus when they open (Tab stays inside), give it back when they close, and close on Escape (an alert only through its cancel action, a sheet only when `dismissible`). Open state is controlled (`open` + `onOpenChange`) or not (`defaultOpen`); `onOpenChange` hears every change either way. A `trigger` element is cloned: clicking it opens, it gets `aria-haspopup`, `aria-expanded` and `aria-controls`, and the bubble kinds point at it. Their idiom (phone or iPad layout and motion) is the provider's `idiom`. Outside Chromium they draw the frosted fallback (or one opaque colour under reduced transparency or `fallback="none"`); under reduced motion they appear and go at once.

```ts
type PresentationAction = { label: string; role?: "destructive" | "cancel"; onAction?: () => void };
type Anchor = RefObject<HTMLElement | null> | { x: number; y: number; width: number; height: number };   // a box in the viewport
```

## Alert

```tsx
<Alert
  title: string
  message?: string
  actions?: PresentationAction[]                // default: one OK. Two short ones share a row (cancel first); more stack (cancel last)
  textField?: { placeholder: string; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; type?: "text" | "password" }
  trigger?: ReactElement
  open? defaultOpen? onOpenChange?
/>
```

A glass panel centered in the window over a dim, `role="alertdialog"`, labelled by its title and described by its message. A tap outside is refused; Escape runs the cancel action. Its glass is interactive: it swells, lights and leans after a finger. A press on a button acts when it lifts on it.

## ConfirmationDialog

```tsx
<ConfirmationDialog
  title: string
  titleVisibility?: "visible" | "hidden" | "automatic"   // default "automatic" (hidden, as iOS)
  message?: string
  actions: PresentationAction[]                // the cancel action isn't drawn: Escape and a tap outside cancel
  trigger?: ReactElement                        // opens it, and is what it points at
  anchor?: Anchor                               // what it points at, when not the trigger
  open? defaultOpen? onOpenChange?
/>
```

A glass bubble with a tail pointing at its trigger or anchor (above it, else below, else beside), `role="dialog"`. A tap outside dismisses.

## Popover

```tsx
<Popover
  trigger?: ReactElement
  anchor?: Anchor
  placement?: "top" | "bottom" | "left" | "right"   // the side of the anchor it tries first; default: above, else below, else beside
  compactAdaptation?: "popover" | "sheet"           // on a phone: keep the bubble (default) or show the content in a sheet
  aria-label?: string
  open? defaultOpen? onOpenChange?
>
  {content}
</Popover>
```

A glass bubble sized to its content (at least 68 x 68, at most the window's room), pointing at its trigger or anchor. A tap outside or Escape dismisses. The content is mounted once: unseen while closed (it sizes the bubble ahead of time), in the bubble while open.

## Sheet

```tsx
<Sheet
  detents?: ("medium" | "large" | { fraction: number } | { height: number })[]   // default ["large"]
  selectedDetent?: number                       // index in detents, controlled
  defaultSelectedDetent?: number
  onSelectedDetentChange?: (index: number) => void
  dragIndicator?: "automatic" | "visible" | "hidden"   // automatic: shown with more than one detent
  cornerRadius?: number
  background?: string                           // one colour instead of the glass and the opaque look
  dismissible?: boolean                         // default true; false: no dismissing drag, outside tap or Escape (a rubber band past the bottom)
  contentInteraction?: "resizes" | "scrolls"    // default "resizes": a drag in the content resizes up to the largest detent, then scrolls
  sizing?: "automatic" | "form" | "page" | { fittedHeight: number }   // on an iPad-sized window with no detents
  trigger?: ReactElement
  id? aria-label? aria-labelledby?
  open? defaultOpen? onOpenChange?
>
  {content}
</Sheet>
```

Below `large` it is glass and, on a phone, floats scaled 8 px in from the sides; at `large` it is opaque and fills the width. A finger drives it 1:1 (a rubber band past the ends), a release picks the detent its speed projects to or dismisses past halfway down, a tap on the grabber goes to the next detent, a wheel pulls it like a finger. The glass to opaque change happens at the middle under a finger and on a spring in time. A sheet opened from inside a sheet stacks over it. What scrolls inside is the content itself when it overflows, or an element marked `data-sheet-scroll`.

## FullScreenCover

```tsx
<FullScreenCover background? trigger? id? aria-label? aria-labelledby? open? defaultOpen? onOpenChange?>{content}</FullScreenCover>
```

The whole window, opaque, sliding up on the sheet's spring. No drag; Escape dismisses.

## Menu

```tsx
<Menu
  label?: ReactNode                             // drawn as a Button
  variant? size? tint? icon?                    // that Button's (default variant "glass")
  trigger?: ReactElement                        // your own trigger instead: cloned with the handlers, ref and aria attributes
  order?: "automatic" | "fixed" | "priority"   // default "automatic": a menu that opens upward lists from the bottom
  align?: "center" | "trailing"                 // default "center"
  disabled?: boolean
  aria-label?: string                           // the menu's label; a string `label` is used otherwise
  open? defaultOpen? onOpenChange?
  className? style?                             // on the trigger's box
>
  <MenuItem onSelect? icon? subtitle? role?: "destructive" disabled? keepOpen? textValue?>{title}</MenuItem>
  <MenuCheckboxItem checked onCheckedChange? icon? subtitle? disabled? keepOpen? textValue?>{title}</MenuCheckboxItem>
  <MenuRadioGroup value onValueChange? title?>
    <MenuRadioItem value icon? subtitle? disabled? textValue?>{title}</MenuRadioItem>
  </MenuRadioGroup>
  <MenuSeparator />
  <MenuSection title?>{items}</MenuSection>
  <Submenu label icon? disabled? order? textValue?>{items}</Submenu>
  <MenuGroup size?: "small" | "medium">{MenuItems}</MenuGroup>   // a row of cells: medium holds 3 (icon over title), small 4 (icons); the rest go on as rows
</Menu>
```

A press on the trigger swells it and, lifted or held, opens the menu about 270 ms in (iPad sooner): the trigger goes round and the glass panel grows out of it, top-aligned with it, opening upward when there's no room below. A finger still down can slide on to a row (a capsule highlight follows it) and lift there to choose; lifted, a tap on a row chooses and a tap outside closes. The open panel leans and lights after a finger. A submenu opens over its parent on a phone (its title row goes back) and beside it on an iPad, on a tap or when a finger rests on it. `textValue` is what type-ahead and an icon-only cell's label read when the title isn't a string.

Keyboard: Enter, Space or ArrowDown on the trigger open it; ArrowUp/ArrowDown/Home/End walk the rows, letters find one, Enter or Space chooses, ArrowRight opens a submenu and ArrowLeft leaves it, Escape or Tab closes, and focus returns to the trigger. The panel is `role="menu"` (labelled), rows are `menuitem`, `menuitemcheckbox` or `menuitemradio` with `aria-checked`; the trigger has `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`.

## ContextMenu

```tsx
<ContextMenu
  menu: ReactNode                               // the items, as in Menu
  preview?: ReactNode                           // shown 240 x 160 in place of the lifted content
  disabled? aria-label? className? style?
  open? defaultOpen? onOpenChange?
>
  {content}
</ContextMenu>
```

A long press lifts the content: it creeps up under the finger, and at 0.7 s the page dims (no blur) and the panel grows under it (above it on an iPad). Lifted or moved before then, nothing happens. A secondary click, the context-menu key or Shift+F10 open it at once. Clicks on the content pass through.

## MenuPicker

```tsx
<MenuPicker<T extends string>
  options: { value: T; label: string; icon?: ReactNode; disabled?: boolean }[]
  value?: T
  defaultValue?: T                              // default: the first option
  onValueChange?: (value: T) => void
  tint?: string                                 // the trigger's colour, default the accent blue
  order?: "automatic" | "fixed" | "priority"   // default "fixed"
  disabled?: boolean
  name?: string                                 // a hidden input holding the value
  aria-label? className? style?
  open? defaultOpen? onOpenChange?
/>
```

The value and an up-down chevron; its menu checks the selection (`menuitemradio` rows).

Menus share the presentations' behaviour (portal, focus, Escape, controlled or not, fallbacks, reduced motion). Under `fallback="none"` the panel is drawn opaque, since a menu over the page needs a backing to be read.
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
| `.alert(title, isPresented:) { actions } message: { }` | `<Alert title message actions open onOpenChange>` |
| `Button(title, role: .destructive / .cancel)` in a presentation | `{ label, role: "destructive" / "cancel", onAction }` |
| `.confirmationDialog(title, isPresented:, titleVisibility:)` | `<ConfirmationDialog title titleVisibility actions trigger>` |
| `.popover(isPresented:, arrowEdge: .top)` | `<Popover placement="bottom" trigger>` (arrowEdge names the bubble's side with the tail) |
| `.presentationCompactAdaptation(.sheet)` | `compactAdaptation="sheet"` |
| `.sheet(isPresented:)` + `.presentationDetents([.medium, .large], selection:)` | `<Sheet detents={["medium", "large"]} selectedDetent onSelectedDetentChange>` |
| `.presentationDragIndicator(.visible)` | `dragIndicator="visible"` |
| `.presentationCornerRadius(r)` / `.presentationBackground(c)` | `cornerRadius={r}` / `background={c}` |
| `.interactiveDismissDisabled()` | `dismissible={false}` |
| `.presentationContentInteraction(.scrolls)` | `contentInteraction="scrolls"` |
| `.presentationSizing(.form / .page / .fitted)` | `sizing="form" / "page" / { fittedHeight }` |
| `.fullScreenCover(isPresented:)` | `<FullScreenCover>` |
| `Menu("Options") { Button(...) }` | `<Menu label="Options"><MenuItem onSelect>` |
| `Menu { } label: { }` / `.menuOrder(.fixed)` | `<Menu trigger={...}>` / `order="fixed"` |
| `Button(role: .destructive)` in a menu | `<MenuItem role="destructive">` |
| `Toggle(isOn:)` in a menu | `<MenuCheckboxItem checked onCheckedChange>` |
| `Picker(selection:)` inside a menu (inline) | `<MenuRadioGroup value onValueChange>` + `<MenuRadioItem>` |
| `Divider()` / `Section("Title")` in a menu | `<MenuSeparator />` / `<MenuSection title="Title">` |
| `Menu("More")` inside a menu | `<Submenu label="More">` |
| `ControlGroup { }.controlGroupStyle(.compactMenu / .menu)` | `<MenuGroup size="small" / "medium">` |
| `.contextMenu { } preview: { }` | `<ContextMenu menu={...} preview={...}>` |
| `Picker(selection:).pickerStyle(.menu)` | `<MenuPicker options value onValueChange>` |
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

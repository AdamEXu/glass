# @adamexu/glass public API (v0.1 contract)

This is the frozen contract the v0.1 work builds against. Anything not listed here is internal. Changing this file is an API change: do it on purpose and in the same commit as the code.

```ts
import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, GlassContainer, GlassSurface, GlassGroup, isGlassSupported, Button, Switch, Slider, SegmentedControl, Alert, ConfirmationDialog, Popover, Sheet, FullScreenCover, Menu, MenuItem, ContextMenu, MenuPicker, TabView, Tab, TabSection, NavigationStack, NavigationPage, NavigationLink, ToolbarItem, ToolbarItemGroup, ToolbarSpacer, useNavigation, List, Form, Section, Text, Label, LabeledContent, SwipeActions, Stepper, ProgressView, Gauge, Link, NavigationPicker, WheelPicker, DatePicker, ColorPicker, TextField, SecureField, TextEditor } from "@adamexu/glass";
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

Content Security Policy: maps are drawn as `data:` images (`img-src data:`), built in workers started from an inline `blob:` URL (`worker-src blob:`). Without `blob:`, serve `@adamexu/glass/worker.js` (the same file, also at `dist/worker.js`) from your origin and pass its URL as `workerUrl` (Vite: `import url from "@adamexu/glass/worker.js?url"`). When no worker can start, maps are built on the main thread: the glass is identical, first paints are slower, and Chrome logs one violation.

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
>
  {label?}                                     // optional: drawn before the switch, the two spread across the row (as in a List); labels the switch
</Switch>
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
  minLabel?: ReactNode                         // drawn before the track (an icon of the low end), decorative
  maxLabel?: ReactNode                         // drawn after it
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

## NavigationStack

```tsx
<NavigationStack<T>
  path?: T[]                                   // controlled path past the root
  defaultPath?: T[]
  onPathChange?: (path: T[]) => void           // push, pop, back button, swipe back
  destination?: (value: T) => ReactElement<NavigationPageProps>   // the page for a value on the path
  backIcon?: ReactNode                         // default: a chevron (Lucide geometry)
  aria-label? className? style?
>
  <NavigationPage                              // the root page
    title?: string
    subtitle?: string
    titleDisplayMode?: "automatic" | "inline" | "large"   // automatic: the page beneath's (the root's is large)
    scrollEdgeEffect?: "automatic" | "soft" | "hard" | "hidden"   // automatic: none at the top, hard once content is under the bar
    toolbar?: ReactNode                        // ToolbarItem, ToolbarItemGroup, ToolbarSpacer
    searchable?: boolean                       // places and draws a search field's capsule (phone: bottom bar; pad: last in the top bar)
    hideBackButton?: boolean
    background?: string                        // default the system background (a List sets its own)
    backdrop?: ReactNode                       // fixed behind the scrolling content
  >
    {content}                                  // scrolls under the bar; a List here uses the page's scroll view
  </NavigationPage>
</NavigationStack>

<ToolbarItem
  placement?: "leading" | "trailing" | "principal" | "bottom" | "status"   // default "trailing"
  label?: string                               // the title, or the accessible name of an icon item
  icon?: ReactNode                             // 24 px, currentColor (Lucide icons fit)
  role?: "close" | "confirm"                   // brings its own icon and label (Close, Done); confirm is prominent
  onClick?: () => void
  disabled?: boolean
  tint?: string
  prominent?: boolean                          // a tinted capsule of its own
  sharedBackground?: boolean                   // false: no glass, out of its neighbours' capsule
  id?: string                                  // keeps an item across pages so it moves with the morph; default its label
  menu?: ReactNode                             // MenuItem, MenuSection, ...: a press opens them from the capsule
/>
<ToolbarItemGroup placement?>{items}</ToolbarItemGroup>
<ToolbarSpacer variant?: "flexible" | "fixed" placement? />
<NavigationLink value={v} disabled? className? style?>{label}</NavigationLink>   // pushes v; in a List, a row with a chevron
useNavigation(): { path, push(value), pop() } | null
```

The stack fills its box. Its bar is glass: items run into capsules (leading from the left, trailing from the right, 12 apart), a title centres when it clears them and leads otherwise, items that do not fit go under a More menu. A push slides the new page in over a dimmed, parallaxed page; the bar's capsules morph to the new page's items. Swipe from anywhere on a pushed page (not the bar's buttons) to go back; let go past half or with a flick to finish. A large title scrolls with the content and hands over to the inline title once it has gone under the bar. Pages beneath the top are `inert`; focus moves to the new page when it was inside the stack. Under reduced motion pages, titles and capsules change at once. Bar layout follows the provider's idiom (phone, pad). Inside a Sheet the bar takes the sheet's metrics.

## List and Form

```tsx
<List
  variant?: "automatic" | "insetGrouped" | "grouped" | "inset" | "plain" | "sidebar"   // automatic: insetGrouped
  editing?: boolean                            // minus or selection circles leading, reorder handles trailing
  selection?: ReadonlySet<string>              // rows' keys; while editing each row has a circle
  onSelectionChange?: (next: Set<string>) => void
  headerWeight?: 400 | 600                     // 400: headers lose their semibold, as a font set on the whole list does
  aria-label? className? style?
>
  <Section header?: ReactNode footer?: ReactNode onDelete?: (index) => void onMove?: (from, to) => void>
    {rows}                                     // each child is a row; give rows keys
  </Section>
</List>
<Form>...</Form>                               // a List with variant="insetGrouped" and form row metrics

<Text subtitle?>{title}</Text>
<Label icon={<Star />}>{title}</Label>         // icon 20 px in the accent colour
<LabeledContent label value? />                // or children as the value
<SwipeActions trailing?: SwipeAction[] leading?: SwipeAction[]>{row}</SwipeActions>
type SwipeAction = { label: string; destructive?: boolean; tint?: string; icon?: ReactNode; onClick?: () => void }
```

What a row is depends on its element: a `NavigationLink` pushes on release and stays highlighted under the new page; a `Button` with no `variant` is the row's press in the accent colour (red with `destructive`); a `Link` opens on release; a `Switch`, `Slider`, `Stepper`, `Gauge`, `SegmentedControl` or a Button with a variant is drawn in the row and keeps its own touches. The press shows after 190 ms held still, a move of 5.5 px along the scroll axis ends it with no action, and a release off the row does nothing. `onDelete` adds swipe to delete and the minus circles; remove the row from your data and it fades while the rest close up. A full swipe acts on the outermost action. Inside a NavigationPage the list scrolls with the page and sets its background; alone it scrolls itself. Rows are `role="listitem"` in a `role="list"` per section; row presses are buttons (links are anchors) for the keyboard. Under reduced motion rows, edit controls and swipes settle at once.

## Stepper, ProgressView, Gauge, Link

These are flat, as on iOS: no glass, so they look the same in every browser and render mode.

```tsx
<Stepper
  value?: number
  defaultValue?: number                        // default 0
  onValueChange?: (value: number) => void      // each step, including each repeat while held
  min?: number                                 // default -Infinity; an end dims its side and stops there, a step past it lands on it
  max?: number                                 // default Infinity
  step?: number                                // default 1
  onIncrement?: () => void                     // the manual form: no value of its own, neither side ever dims
  onDecrement?: () => void
  label?: ReactNode                            // at the leading edge, the control at the trailing one
  labelHidden?: boolean                        // the label is only spoken; the control sits at the leading edge on its stronger fill
  disabled?: boolean                           // stops responding; looks the same, as on iOS
  incrementLabel?: string                      // the manual form's button names, default "Increment" / "Decrement"
  decrementLabel?: string
  name?: string                                // a hidden input holding the value
  {...aria-* props, id, className, style}      // id and aria-* go on the role="spinbutton" (the manual form: on its role="group")
/>
```

A press shows at once and acts when it lifts, on the side under the finger; released off the control it does nothing. Held, it repeats from touch-down: 506 ms, five at 501 ms, fourteen at 102 ms, then every 52 ms. With a value it is a `role="spinbutton"` (ArrowUp/ArrowRight step up, ArrowDown/ArrowLeft down, Home and End jump to a finite min or max); the manual form is two buttons in a `role="group"` (arrow keys step too).

```tsx
<ProgressView
  value?: number | null                        // null or left out: indeterminate
  max?: number                                 // default 1
  variant?: "automatic" | "circular" | "linear"   // automatic: a bar with a value, a spinner without; circular always spins; linear without a value is an empty, still track
  size?: "mini" | "small" | "regular" | "large" | "extraLarge"   // spinners: 14 px (mini, small), 20, 37 (large, extraLarge)
  tint?: string                                // a bar's fill, a spinner's blades
  label?: ReactNode                            // under a spinner (centered, secondary), over a bar
  currentValueLabel?: ReactNode                // under a bar
  {...aria-* props, id, className, style}      // on the role="progressbar" element
/>
```

A `role="progressbar"`: with a value it has `aria-valuenow`, `aria-valuemin` 0 and `aria-valuemax`; without one it is `aria-busy` (a spinner is named "Loading" unless labelled). A bar's value changes in a step, never animated. The spinner is 16 frames stepped on the compositor, so it keeps time with the main thread busy; it keeps turning under reduced motion, since the turning is what says the work is going on.

```tsx
<Gauge
  value: number
  min?: number                                 // default 0; the value is clamped to min..max
  max?: number                                 // default 1
  variant?: "automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity"   // automatic = linearCapacity
  label?: ReactNode                            // centered over the bar; in the ring's opening; spoken only where a variant doesn't draw it
  currentValueLabel?: ReactNode
  minimumValueLabel?: ReactNode
  maximumValueLabel?: ReactNode
  tint?: string | string[]                     // a colour, or a gradient's colours across the whole bar
  animated?: boolean                           // value changes ease on a critically damped spring (a step under reduced motion)
  {...aria-* props, id, className, style}      // on the role="meter" element
/>
```

```tsx
<Link
  href: string
  tint?: string                                // default the accent blue
  disabled?: boolean                           // the label at a quarter of its colour, no href, aria-disabled
  onOpen?: (href: string) => boolean | void    // runs on click; return true when you've handled it and the browser doesn't follow
  {...AnchorHTMLAttributes<HTMLAnchorElement>, ref}   // target, rel, onClick, aria-*, ...
>
  {label}
</Link>
```

A real `<a>`. Pressed, it dims a moment after the touch and fades back from the release.

| SwiftUI | @adamexu/glass |
| --- | --- |
| `Stepper(title, value:, in:, step:)` | `<Stepper label value min max step onValueChange>` |
| `Stepper(title) { } onDecrement: { }` | `<Stepper label onIncrement onDecrement>` |
| `ProgressView()` / `ProgressView(value:, total:)` | `<ProgressView />` / `<ProgressView value max>` |
| `.progressViewStyle(.circular / .linear)` | `variant="circular" / "linear"` |
| `Gauge(value:, in:) { } currentValueLabel: { }` | `<Gauge value min max label currentValueLabel>` |
| `.gaugeStyle(.accessoryCircular)` | `variant="accessoryCircular"` |
| `withAnimation { value = x }` on a Gauge | `animated` |
| `Link(title, destination:)` | `<Link href>` |
| `.environment(\.openURL, OpenURLAction { })` | `onOpen` |
| `.labelsHidden()` | `labelHidden` |

## NavigationPicker

```tsx
<NavigationPicker<T extends string>
  label: ReactNode                              // the row's title
  title?: string                                // the pushed page's title, default the label when it is a string
  options: { value: T; label: string; disabled?: boolean }[]
  value?: T
  defaultValue?: T                              // default: the first option
  onValueChange?: (value: T) => void
  disabled?: boolean
  name?: string                                 // a hidden input holding the value
/>
```

A row of a List or Form inside a NavigationStack: the label, the selected option's label and a disclosure chevron. Pressing it pushes an inline-titled page listing the options with a check on the selection; picking another selects it and goes back, picking the selection stays. The stack draws the page itself (no `destination` needed); while it is shown the stack's path holds an opaque entry for it.

## WheelPicker

```tsx
<WheelPicker<T extends string>
  options: { value: T; label: string }[]
  value?: T
  defaultValue?: T                              // default: the first option
  onValueChange?: (value: T) => void            // once, when the wheel comes to rest on another option
  width?: number                                // default 330 on a phone (a Form row's), 320 on an iPad
  disabled?: boolean
  name?: string                                 // a hidden input holding the value
  {...aria-* props, id, className, style}       // aria-label names the column; id, className and style go on the wheel
/>
```

One column of options on a cylinder (rows 30 apart, the band in gray). A finger or mouse drags it 1:1 past a 10 px gate and flings it on lift; a tap on a row turns it there; past an end it rubber-bands. A notched mouse wheel turns one row per notch, a trackpad follows 1:1 and rests on the nearest row 120 ms after it stops. The column is a `spinbutton`: ArrowUp/ArrowDown step, PageUp/PageDown step five, Home/End go to the ends. Under reduced motion it still follows the finger, but every settle (a lift, a tap, a key) lands at once.

## DatePicker

```tsx
<DatePicker
  value?: Date
  defaultValue?: Date                           // default: now
  onValueChange?: (date: Date) => void          // a day picked, a wheel come to rest
  components?: "date" | "hourAndMinute" | "dateAndTime"   // default "dateAndTime"
  variant?: "compact" | "graphical" | "wheel"  // default "compact"; graphical with hourAndMinute draws compact
  min?: Date
  max?: Date
  locale?: string                               // BCP 47, default the browser's: names, column order, first weekday, 12 or 24 hours
  tint?: string                                 // the accent: today, the open pill, the calendar's chevrons
  disabled?: boolean
  label?: ReactNode                             // or children
  labelHidden?: boolean                         // not drawn; still names the control
  name?: string                                 // a hidden input in local ISO 8601: "YYYY-MM-DD", "HH:MM" or "YYYY-MM-DDTHH:MM" by components
  {...aria-* props, id, className, style}       // on the role="group" root, labelled by the label
/>
```

- `compact`: the label and one or two pills (the date, the time). A pill (`aria-haspopup="dialog"`, `aria-expanded`) pops up a glass panel under it (over it when it sits below the window's middle) with the calendar or a time wheel; the panel grows from the pill on a spring, the other pill moves it across, a tap outside or Escape closes it and focus goes back to the pill. Held, a pill's text fades.
- `graphical`: the month in place. Swipe it (a release past 215 px/s turns the page that way, slower goes to the nearest), or step it with the arrows; the title opens month and year wheels. A lone calendar's row is 22 px taller at each end until a day is first picked, then tight, as iOS's is. With `dateAndTime` a Time row with a pill follows.
- `wheel`: the columns in place (date, time, or days with "Today" plus the time), under the label on a phone and beside it on an iPad. The hour wheel past its ends isn't a clock: 11 forward lands on AM, 12 back on PM.
- Keyboard: the days are a `grid` of `gridcell` buttons (one tab stop); arrows move a day or a week, Home/End the week's ends, PageUp/PageDown a month (the page turns along), Enter/Space pick. Wheel columns are `spinbutton`s as in WheelPicker.
- "Today" is read from the clock (`new Date()`); to pin it in a test or demo, fake the clock.
- The pop-up is presentation glass (frosted, opaque or plain under the fallbacks, as Popover); under reduced motion it appears and goes at once, pages turn at once and wheels settle at once.

## ColorPicker

```tsx
<ColorPicker
  value?: string                                // "#RRGGBB", "#RRGGBBAA" or "color(display-p3 r g b / a)"; "#RGB" and "rgb()" are read too
  defaultValue?: string                         // default: the accent blue
  onValueChange?: (color: string) => void       // "#RRGGBB" ("#RRGGBBAA" when not opaque), or color(display-p3 ...) past sRGB
  supportsOpacity?: boolean                     // default true
  disabled?: boolean
  label?: ReactNode                             // or children
  labelHidden?: boolean
  name?: string                                 // a hidden input holding the value as onValueChange gives it
  open? defaultOpen? onOpenChange?
  {...aria-* props, id, className, style}       // aria-label/labelledby name the well; id, className and style go on the row
/>
```

The label and the well: a rainbow ring, a gap of the row's colour, the colour (28 px, 36 on an iPad). Clicking it (`aria-haspopup="dialog"`) opens a sheet on a phone (one detent, floating scaled) or a popover beside it on an iPad (no close button). Inside: a close button and Chrome's eyedropper (`EyeDropper`, disabled where the browser has none), Grid / Spectrum / Sliders tabs (a SegmentedControl; the last tab is kept), the grid as a `listbox` (arrow keys walk it), the spectrum and every track as `slider`s, RGB fields, a hex field whose label switches between sRGB and Display P3 (the values convert), the opacity track, the swatch and saved colours (`+` saves the current one). Sheet and popover share the presentations' behaviour and fallbacks.
## TextField, SecureField, TextEditor

```tsx
<TextField
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  placeholder?: string                          // SwiftUI's title / prompt
  label?: ReactNode                             // drawn beside the field, 8 px before it (LabeledContent); names the field
  variant?: "automatic" | "plain" | "roundedBorder"   // default "automatic" (= "plain")
  axis?: "horizontal" | "vertical"              // default "horizontal"; "vertical" is a <textarea> that grows with its text
  lineLimit?: number | [min: number, max: number]   // vertical only: rows jump (no animation); past max it scrolls
  onSubmit?: (value: string) => void            // Return in a one-line field, which also ends editing
  tint?: string                                 // caret, handles and selection; default iOS's caret blue
  autoCorrect?: boolean                         // false: autocorrect="off" and spellCheck false
  editMenu?: boolean                            // default true: the glass text-edit menu after a selection or a tap on the caret
  ref?: Ref<HTMLInputElement | HTMLTextAreaElement>
  {...InputHTMLAttributes}                      // name, form, required, disabled, readOnly, autoFocus, autoComplete, inputMode,
                                                // autoCapitalize, spellCheck, enterKeyHint, maxLength, pattern, aria-*, data-*,
                                                // onFocus, onBlur, onKeyDown, onChange, onPaste, onCompositionStart, ... go on the element
  className? style?                             // on the outer box (the label's row when `label` is given)
/>
<SecureField {...the same, without axis and lineLimit} />    // a real type="password" input; autoCorrect off
<TextEditor
  value? defaultValue? onValueChange? tint? autoCorrect? editMenu? ref?
  minHeight?: number                            // grows with its text from here
  height?: number                               // fixed: scrolls inside
  {...TextareaHTMLAttributes}                   // name, form, required, disabled, readOnly, aria-*, ... (no placeholder, as SwiftUI)
  className? style?
/>
```

Real `<input>` and `<textarea>` elements, so forms, autofill, IME, undo, spell checking and native selection are the browser's. What is drawn: a 2 px caret on half pixels that blinks in iOS's discrete steps (1 s, restarted solid by any move or key, first shown 180 ms after focus, gone at once on blur; it keeps blinking under reduced motion, as iOS's does), the selection fill (line-tall, to the text view's edge on wrapped lines) and its handles (the end handle is clipped by the field unless a touch made the selection), and a secure field's discs, where the last character typed shows for 2 s (not the first into an empty field, never on backspace or while composing). Return in a one-line field calls `onSubmit` and ends editing; inside a form the browser's own submission still runs. Composition (IME) never submits. A vertical field and an editor take Return as a new line. The accessible name is `aria-label`, else `label`, else the placeholder; `disabled` looks the same, as on iOS.

The text-edit menu is glass, like a menu: a press-and-lift that makes a selection opens Cut, Copy, (Paste,) AutoFill, Look Up and a chevron; a tap on the caret where it already stood opens Select, Select All, (Paste,) AutoFill 305 ms later. Paste shows only when this page cut or copied text, or the clipboard can be read without a prompt. The chevron morphs the capsule into a menu (Cut, Copy, Paste; AutoFill; Look Up, Translate, Search Web; Share...). Look Up, Translate and Search Web open a search page in a new tab; Share is the browser's share sheet (off where there is none); AutoFill is drawn off. The menu follows the fallback modes and reduced motion as menus do. The browser's own context menu stays on a secondary click.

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
| `Picker(selection:).pickerStyle(.navigationLink)` in a Form | `<NavigationPicker label options value onValueChange>` |
| `NavigationStack(path:) { }.navigationDestination(for:)` | `<NavigationStack path onPathChange destination>` |
| `.navigationTitle` / `.navigationSubtitle` | `<NavigationPage title subtitle>` |
| `.navigationBarTitleDisplayMode(.inline)` | `titleDisplayMode="inline"` |
| `.scrollEdgeEffectStyle(.soft, for: .top)` / `.scrollEdgeEffectHidden()` | `scrollEdgeEffect="soft"` / `"hidden"` |
| `.toolbar { ToolbarItem(placement: .topBarTrailing) { Button } }` | `toolbar={<ToolbarItem placement="trailing" label icon onClick />}` |
| `ToolbarItemGroup` / `ToolbarSpacer(.fixed)` | `<ToolbarItemGroup>` / `<ToolbarSpacer variant="fixed">` |
| `Button(role: .close)` / `Button(role: .confirm)` in a toolbar | `<ToolbarItem role="close">` / `role="confirm"` |
| `.sharedBackgroundVisibility(.hidden)` | `sharedBackground={false}` |
| `.navigationBarBackButtonHidden()` | `hideBackButton` |
| `.searchable(text:)` (its place in the bar) | `searchable` |
| `NavigationLink(value:)` | `<NavigationLink value>` |
| `@Environment(\.dismiss)` / path access | `useNavigation()` |
| `List { Section(header:footer:) { } }.listStyle(.plain)` | `<List variant="plain"><Section header footer>` |
| `Form { }` | `<Form>` |
| `ForEach.onDelete` / `.onMove` | `<Section onDelete onMove>` |
| `\.editMode` / `List(selection:)` | `editing` / `selection onSelectionChange` |
| `.swipeActions(edge: .leading) { }` | `<SwipeActions leading={[...]}>` |
| `Label("Wi-Fi", systemImage:)` / `LabeledContent("Name", value:)` | `<Label icon>` / `<LabeledContent label value>` |
| `Toggle("Wi-Fi", isOn:)` | `<Switch>Wi-Fi</Switch>` |
| `Slider(...) minimumValueLabel: maximumValueLabel:` | `<Slider minLabel maxLabel>` |
| `Button("Delete", role: .destructive)` in a List | `<Button destructive>` (no variant: the row's press) |
| `Picker(selection:).pickerStyle(.wheel)` | `<WheelPicker options value onValueChange>` |
| `DatePicker(_:selection:in:displayedComponents:)` | `<DatePicker value onValueChange min max components>` |
| `.datePickerStyle(.compact / .graphical / .wheel)` | `variant="compact" / "graphical" / "wheel"` |
| `displayedComponents: [.date, .hourAndMinute]` | `components="dateAndTime"` (or `"date"`, `"hourAndMinute"`) |
| `.environment(\.locale, Locale(identifier:))` on a DatePicker | `locale` |
| `ColorPicker(_:selection:supportsOpacity:)` | `<ColorPicker value onValueChange supportsOpacity>` |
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
| `TextField("Name", text: $name)` | `<TextField placeholder="Name" value onValueChange>` |
| `TextField(..., prompt: Text("..."))` | `placeholder="..."` |
| `TextField(..., axis: .vertical).lineLimit(3...6)` | `<TextField axis="vertical" lineLimit={[3, 6]}>` |
| `.textFieldStyle(.roundedBorder / .plain)` | `variant="roundedBorder" / "plain"` |
| `LabeledContent("Label") { TextField(...) }` | `<TextField label="Label">` |
| `.onSubmit { }` | `onSubmit` |
| `.textContentType(.emailAddress)` / `.keyboardType(.emailAddress)` | `autoComplete="email"` / `inputMode="email"` |
| `.textInputAutocapitalization(.never)` / `.autocorrectionDisabled()` | `autoCapitalize="none"` / `autoCorrect={false}` |
| `.submitLabel(.search)` | `enterKeyHint="search"` |
| `.tint(c)` on a field | `tint={c}` |
| `SecureField("Password", text:)` | `<SecureField placeholder="Password" value onValueChange>` |
| `TextEditor(text:).frame(minHeight: 120)` / `.frame(height: 80)` | `<TextEditor minHeight={120}>` / `height={80}` |
| `.disabled(true)` on a field | `disabled` |

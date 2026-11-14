# @adamexu/glass public API (v0.1 contract)

This is the frozen contract the v0.1 work builds against. Anything not listed here is internal. Changing this file is an API change: do it on purpose and in the same commit as the code.

```ts
import "@adamexu/glass/styles.css";
import { GlassProvider, Glass, GlassContainer, GlassSurface, GlassGroup, isGlassSupported, Button, Switch, Slider, SegmentedControl, Alert, ConfirmationDialog, Popover, Sheet, FullScreenCover, Menu, MenuItem, ContextMenu, MenuPicker, TextField, SecureField, TextEditor } from "@adamexu/glass";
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

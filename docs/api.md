# @adamexu/glass API reference

`@adamexu/glass` is Liquid Glass for React, shaped after SwiftUI: components take SwiftUI's names, arguments and modifiers as props (`GlassEffect glass={{ variant, tint, interactive }}`, `Toggle isOn`, `TabView selection`, `Button buttonStyle`). Everything below is exported from the package root, `packages/glass/src/index.ts`; anything not listed there is internal. Not affiliated with Apple.

Sizes are CSS px, which the library treats as iOS points. Every component is a client component (`"use client"`).

## Contents

1. [Install and setup](#install-and-setup)
2. [Setup and provider](#setup-and-provider)
3. [Glass primitives](#glass-primitives)
4. [Buttons](#buttons)
5. [Controls](#controls)
6. [Input](#input)
7. [Lists and forms](#lists-and-forms)
8. [Menus](#menus)
9. [Navigation](#navigation)
10. [Pickers](#pickers)
11. [Presentation](#presentation)
12. [Segmented picker](#segmented-picker)
13. [Sheet](#sheet)
14. [Slider](#slider)
15. [Switch](#switch)
16. [System UI](#system-ui)
17. [Tab view](#tab-view)
18. [Low-level and support exports](#low-level-and-support-exports)

## Install and setup

```sh
npm install @adamexu/glass
```

- **ESM only.** `"type": "module"`, with types at `dist/index.d.ts`. One entry point: `import { ... } from "@adamexu/glass"`.
- **Peer dependencies:** `react >= 19` and `react-dom >= 19`.
- **Dependency:** `lucide-react` (pinned, 1.86.0), which the components use for some of their glyphs. Props that take an icon component (`Button icon`, `ToolbarItem icon`, `NavigationStack backIcon`) accept Lucide icons.
- **CSS:** each component module imports its own stylesheet, so there is no stylesheet to import. The package declares `sideEffects: ["**/*.css"]` so bundlers keep them. Each stylesheet is also reachable on its own through the `./*.css` export, as `@adamexu/glass/<dir>/<file>.css`, for example `@adamexu/glass/tabview/tabview.css` or `@adamexu/glass/list/list.css`. The two top-level ones are `@adamexu/glass/glass-effect.css` and `@adamexu/glass/srgb-blend.css`.
- **Workers:** the components start their own module Web Workers with `new Worker(new URL("./x.worker.js", import.meta.url), { type: "module" })` (the glass map builder, and the switch, slider, segmented and tab bar lenses). Bundlers that understand that pattern (Vite, webpack 5, Turbopack) emit the worker files with no configuration; with Vite, keep the package out of dev pre-bundling (`optimizeDeps: { exclude: ["@adamexu/glass"] }`) so the worker URLs resolve in `vite dev`. Each worker ships as one self-contained file. Without `Worker` or `OffscreenCanvas`, glass maps are built on the main thread instead.
- **Fonts:** the components draw text in Inter. The eight Inter files (Regular, Medium, SemiBold, Bold; `.woff2` and `.ttf`) ship in `dist/fonts`, and the stylesheets reference them by relative URL, so the bundler emits them too. Inter is under the SIL Open Font License 1.1 (`dist/fonts/OFL.txt`).
- **Content Security Policy:** glass maps are PNG `data:` URLs inside SVG filters (`img-src data:`), and the workers are files from your own origin as your bundler emits them.

```tsx
import { GlassProvider, Toggle, Form, Section, Label } from "@adamexu/glass";
import { Wifi } from "lucide-react";

export function Settings() {
  return (
    <GlassProvider scheme="light">
      <Form>
        <Section header="Network">
          <Toggle defaultOn>
            <Label title="Wi-Fi" icon={<Wifi size={20} />} />
          </Toggle>
        </Section>
      </Form>
    </GlassProvider>
  );
}
```

### Browser support

Chromium only: Chrome, Edge, Arc, Brave, Opera, Android Chrome and Electron. The glass is SVG filters used as `backdrop-filter`, which only Chromium renders. Other browsers, including Safari, Firefox and every browser on iOS, are not supported, and there is no fallback.

On a display that reports `(color-gamut: p3)`, filters run on P3-encoded input; the library converts to sRGB around its color math (see `SrgbFilter` and `SrgbBlend`).

## Setup and provider

### `GlassProvider`

System-wide inputs to every piece of glass inside it: SwiftUI's color scheme and the Liquid Glass Tint Amount setting. Glass outside any provider uses the defaults.

```tsx
<GlassProvider scheme="dark" tintAmount={0.5} idiom="auto">
  {children}
</GlassProvider>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `scheme` | `"light" \| "dark"` | `"light"` | The color scheme (`.preferredColorScheme`). There is no `"system"` value: pass the scheme you want. |
| `tintAmount` | `number` | `0.5` | Tint Amount, 0 (most clear) through 1 (most tinted). iOS's default is the middle. |
| `idiom` | `"auto" \| "phone" \| "pad" \| "duo"` | `"auto"` | The device, for what differs by it (a press's reach). `"auto"`: a window under 668 pt wide is a phone, else an iPad. |
| `children` | `ReactNode` | | |

### `useGlassSettings(): GlassSettings`

Reads the nearest provider's settings.

### `type GlassSettings`

```ts
type GlassSettings = {
  scheme: "light" | "dark";
  tintAmount: number;
  idiom: "auto" | "phone" | "pad" | "duo";
};
```

## Glass primitives

### `GlassEffect`

SwiftUI's `.glassEffect(glass, in: shape)` on a fixed-size frame. Defaults match SwiftUI: regular glass in a capsule. `width` and `height` are required: glass is never auto-sized. Inside a `GlassEffectContainer` its glass is drawn by the container, merged with the other members'.

```tsx
<GlassEffect glass={{ variant: "regular", tint: "#0088ff", interactive: true }} shape={{ type: "rect", cornerRadius: 24 }} width={200} height={120}>
  <span>Hello</span>
</GlassEffect>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `width` | `number` | required | Frame width (pt). |
| `height` | `number` | required | Frame height (pt). |
| `glass` | `Glass` | `{}` (regular) | Variant, tint and interactivity. |
| `shape` | `GlassShape` | `{ type: "capsule" }` | |
| `id` | `string` | | `.glassEffectID`: matches this glass across changes in its container, for morphs. |
| `union` | `string` | | `.glassEffectUnion(id:)`: glass of one union id is drawn as one shape over their frames. |
| `transition` | `GlassTransition` | `"matchedGeometry"` | `.glassEffectTransition`, when this glass appears in or leaves its container. |
| `standalone` | `boolean` | `false` | Draw as glass of its own even inside a `GlassEffectContainer`. |
| `margin` | `number` | | How far (pt) the filter layer reaches past the shape. By default 40, cut back to the viewport. Give a fixed value for glass that moves or scales every frame, so its maps are not rebuilt as it does. |
| `scales` | `boolean` | `false` | Glass drawn scaled at times (a swell, a morph): its maps stay whole images rather than tiles. Implied by a fixed `margin`. |
| `children` | `ReactNode` | | Content, drawn over the glass. Text defaults to black (light) or white (dark). |
| `className`, `style` | | | |
| ...rest | `HTMLAttributes<HTMLDivElement>` | | Event handlers, `aria-*` and so on, on the root `div`. |

`frostSize`, `tail`, `tableSize`, `lensGrid` and `material` are also accepted; they are fitting knobs the library's own components use (a popover's tail, a measured frost size) and take internal types.

### `type Glass`

SwiftUI's `Glass` value: `.regular`, `.clear` or `.identity`, plus modifiers.

```ts
type Glass = {
  variant?: "regular" | "clear" | "identity"; // default "regular"; "identity" draws no glass
  tint?: string;                               // .tint(_:), any CSS color
  interactive?: boolean;                       // .interactive(): press scale, lean after the finger, light
};
```

### `type GlassShape` and `type CornerStyle`

```ts
type GlassShape =
  | { type: "capsule"; style?: CornerStyle }
  | { type: "circle" }
  | { type: "rect"; cornerRadius: number; style?: CornerStyle };

type CornerStyle = "continuous" | "circular"; // default "continuous"
```

### `GlassEffectContainer`

SwiftUI's `GlassEffectContainer(spacing:)`. The `GlassEffect`s inside draw as one piece of glass, merging where they come within `spacing` of each other, with one filter for all of them. Members with an `id` morph along `animation` when they move, change shape, appear or leave. The container renders a `div`; lay members out inside it with ordinary CSS.

```tsx
const [expanded, setExpanded] = useState(false);

<GlassEffectContainer spacing={40} style={{ display: "flex", gap: 12 }}>
  <GlassEffect id="bar" glass={{ interactive: !expanded }} width={expanded ? 300 : 64} height={64} onClick={() => setExpanded(!expanded)}>
    <Pencil />
  </GlassEffect>
  {expanded ? (
    <GlassEffect id="extra" transition="materialize" shape={{ type: "circle" }} width={64} height={64}>
      <Star />
    </GlassEffect>
  ) : null}
</GlassEffectContainer>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `spacing` | `number` | `8` | Merge distance (pt). |
| `animation` | `GlassAnimation \| null` | `"default"` | The transaction's animation. `null` applies changes at once (for example while dragging). |
| `margin` | `number` | | How far the filter layer reaches past the members (pt). By default 40, cut back to the viewport; a fixed value is not cut. |
| `draggable` | `boolean` | `false` | Members will be moved directly every frame (dragged). Costs more render passes at rest, so a touch finds the filters ready. |
| `tintLayer` | `boolean` | `false` | Members' tints drawn by a filter of their own: fewer passes, for glass that moves with what is under it. |
| `children`, `className`, `style` | | | |

### `type GlassAnimation`

```ts
type GlassAnimation =
  | "default"   // measured on iOS 27.2
  | "smooth"    // duration 0.5, bounce 0
  | "snappy"    // 0.5, 0.15
  | "bouncy"    // 0.5, 0.3
  | { response: number; dampingFraction: number }
  | { linear: number };
```

### `type GlassTransition`

`"matchedGeometry" | "materialize" | "identity"`.

### `useGlassContainer()`

Returns the `GlassEffectContainer` a component is in, or `null`. The returned API object's type is internal.

### `GlassGroup` and `OutOfGlassGroup`

`GlassGroup` makes plain glass share filters while the page scrolls: while scrolling, glass in the group with the same kernels is drawn by one stack of filter layers per band (about the cost of one filter), and at rest each glass goes back to its own filters, pixel for pixel what it draws alone. Nothing merges and every glass keeps its own material. Its stacks sit at the back of the group, so there must be no opaque content between the group and its glass.

```tsx
<GlassGroup className="page">
  <Button buttonStyle="glass">One</Button>
  <Button buttonStyle="glass">Two</Button>
</GlassGroup>
```

Props: `children`, `className`, `style`.

`OutOfGlassGroup` (`{ children }`): glass inside draws its own layers, as if outside any group. Use it around glass with opaque content behind it inside a group (a `List`'s rows).

`useGlassGroup()` returns the group's `GroupApi`, or `null`. `type GroupApi` (`register`, `touch`, `lift`) and `type GroupMemberSpec` are exported for custom members; their fields use internal types.

### Baking: `BakeProvider` and `useBakeRoot`

Glass whose backdrop moves with it (glass on a page that scrolls together with its background, list rows) can be drawn once at rest into the scroller's own tiles, so scrolling costs no filter passes. `useBakeRoot(root, { rigid })` creates a bake root for the element in `root`; provide it to the glass inside with `BakeProvider`.

```tsx
const root = useRef<HTMLDivElement>(null);
const bake = useBakeRoot(root, { rigid: true });

<div ref={root} style={{ overflow: "auto" }}>
  <BakeProvider value={bake}>
    <GlassGroup>{/* buttons */}</GlassGroup>
  </BakeProvider>
</div>
```

- `useBakeRoot(root: RefObject<HTMLElement | null>, options?: { rigid?: boolean })`: returns the bake root, or `null` on the server and first render. `rigid`: the backdrop is inside the root too, in one piece with its glass, so it need not be a flat color.
- `BakeProvider`: a React context provider; pass `value={bake}`.

Anything that could change the backdrop (a press, a mutation or an animation nearby) puts the glass back on its live filters until things have been still for a moment.

## Buttons

### `Button`

SwiftUI's `Button` with `.buttonStyle`, `.controlSize`, `.buttonBorderShape`, `role:` and `.tint`. Renders a `<button>`.

```tsx
import { Heart, Plus, Trash2 } from "lucide-react";

<Button buttonStyle="glass" onClick={save}>Save</Button>
<Button buttonStyle="glassProminent" icon={Heart}>Like</Button>
<Button buttonStyle="glass" icon={Plus} borderShape="circle" labelStyle="iconOnly" aria-label="Add" />
<Button buttonStyle="bordered" role="destructive" icon={Trash2}>Delete</Button>
<Button buttonStyle="borderedProminent" controlSize="large" tint="#34C759">Continue</Button>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `buttonStyle` | `ButtonStyleName` | `"automatic"` | `.buttonStyle(_:)`. `automatic` is `borderless`, as outside lists and toolbars on iOS. |
| `glass` | `"regular" \| "clear"` | `"regular"` | The glass styles' variant (`.buttonStyle(.glass(.clear))`). |
| `controlSize` | `ControlSize` | `"regular"` | `.controlSize(_:)`. |
| `borderShape` | `BorderShape` | `"automatic"` | `.buttonBorderShape(_:)`. `{ roundedRectangle: r }` is `.roundedRectangle(radius: r)`. |
| `role` | `ButtonRole` | | `Button(role:)`. |
| `tint` | `string` | | `.tint(_:)`, any CSS color. |
| `icon` | Lucide icon component | | Drawn as the Label's icon. |
| `labelStyle` | `"automatic" \| "titleAndIcon" \| "titleOnly" \| "iconOnly"` | `"automatic"` | `.labelStyle(_:)`. Prominent and bordered buttons in a circle show only the icon. |
| `font` | `number` | by style and size | Label size (pt), whatever the control size. |
| `children` | `ReactNode` | | The title. |
| `disabled` | `boolean` | `false` | |
| `type` | button type | `"button"` | |
| ...rest | `ButtonHTMLAttributes<HTMLButtonElement>` | | Except `style`, `children` and `role`, which are the props above. `onClick` fires on a press. |

### Button types

```ts
type ButtonStyleName = "automatic" | "glass" | "glassProminent" | "plain" | "bordered" | "borderedProminent" | "borderless";
type ControlSize = "mini" | "small" | "regular" | "large" | "extraLarge";
type BorderShape = "automatic" | "capsule" | "circle" | "roundedRectangle" | { roundedRectangle: number };
type ButtonRole = "destructive" | "cancel" | "close" | "confirm";
type ButtonProps; // the props above
```

### `usePixelScale(): number`

Device pixels per CSS px, as a whole number (SwiftUI's display scale: 3 on iPhone, 2 on iPad). Updates when the window moves between displays.

## Controls

### `Stepper`

SwiftUI's `Stepper`. The label goes at the leading edge, the control at the trailing one.

```tsx
const [quantity, setQuantity] = useState(1);
<Stepper value={quantity} onChange={setQuantity} in={[0, 10]}>
  <Text>Quantity: {quantity}</Text>
</Stepper>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `value` | `number` | | Controlled. Leave it out and the stepper keeps its own, from `defaultValue`. |
| `defaultValue` | `number` | `0` | |
| `onChange` | `(value: number) => void` | | |
| `in` | `readonly [number, number]` | unbounded | Its ends dim their side and it stops there. |
| `step` | `number` | `1` | |
| `onIncrement`, `onDecrement` | `() => void` | | SwiftUI's `onIncrement:onDecrement:` form: no value of its own, neither side dims. |
| `disabled` | `boolean` | `false` | Looks the same; stops responding. |
| `labelsHidden` | `boolean` | `false` | `.labelsHidden()`: the label is only spoken. |
| `children` | `ReactNode` | | The label. |
| `className`, `style`, `aria-label` | | | |

`type StepperProps` is exported.

### `ProgressView`

A bar with a `value`, a spinner without one.

```tsx
<ProgressView />                                   {/* spinner */}
<ProgressView>Loading</ProgressView>
<ProgressView value={0.4} currentValueLabel="40%"><Text>Downloading</Text></ProgressView>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `value` | `number \| null` | | Leave it out (or `null`) for the spinner. |
| `total` | `number` | `1` | |
| `children` | `ReactNode` | | Label: under a spinner, over a bar. |
| `currentValueLabel` | `ReactNode` | | Under a bar. |
| `progressViewStyle` | `"automatic" \| "circular" \| "linear"` | `"automatic"` | `circular` always spins; `linear` with no value is an empty, still track. |
| `controlSize` | `ControlSize` | `"regular"` | Spinners only: 14 pt (mini, small), 20, 37 (large, extraLarge). |
| `tint` | `string` | | A bar's fill, a spinner's blades. |
| `className`, `style`, `aria-label` | | | |

`type ProgressViewProps` is exported.

### `Gauge`

```tsx
<Gauge value={0.7} currentValueLabel="70%" minimumValueLabel="0" maximumValueLabel="1"><Text>Battery</Text></Gauge>
<Gauge value={0.7} tint={["#FF2D55", "#34C759"]}><Text>Gradient</Text></Gauge>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `value` | `number` | required | Clamped to `in`. |
| `in` | `readonly [number, number]` | `[0, 1]` | |
| `children` | `ReactNode` | | The label. |
| `currentValueLabel`, `minimumValueLabel`, `maximumValueLabel` | `ReactNode` | | |
| `gaugeStyle` | `GaugeStyle` | `"automatic"` | `automatic` is `linearCapacity`. |
| `tint` | `string \| readonly string[]` | | A color, or a gradient's colors (spanning the whole bar). |
| `animated` | `boolean` | `false` | A value change animates (`withAnimation`); otherwise it steps. |
| `className`, `style`, `aria-label` | | | |

```ts
type GaugeStyle = "automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity";
```

`type GaugeProps` is exported.

### `Link` and `openLink`

SwiftUI's `Link`. Alone it dims while held and opens on release; in a `List` row the row takes the press.

```tsx
<Link destination="https://example.com"><Text>Documentation</Text></Link>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `destination` | `string` | required | The URL. |
| `children` | `ReactNode` | | Title or a `Label`, drawn in the tint. |
| `tint` | `string` | accent | |
| `disabled` | `boolean` | `false` | |
| `openURL` | `(url: string) => boolean \| void` | | `.environment(\.openURL)`: return `true` when handled. By default a new tab opens. |
| `className`, `style` | | | |

`openLink(destination: string, openURL?)` runs the same open: calls `openURL`, and opens a new tab unless it returned `true`. `type LinkProps` is exported.

## Input

### `TextField`, `SecureField`, `TextEditor`

SwiftUI's text inputs, with the glass caret, selection handles and text-edit menu.

```tsx
const [name, setName] = useState("");
<TextField title="Name" text={name} onTextChange={setName} autoComplete="name" />
<TextField title="Email" inputMode="email" autoCapitalize="none" />
<TextField title="Notes" axis="vertical" lineLimit={[2, 5]} />
<SecureField title="Password" />
<TextEditor minHeight={120} />
```

Props shared by all three:

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `text` | `string` | | Controlled. Leave it out and the field keeps its own, from `defaultValue`. |
| `defaultValue` | `string` | `""` | |
| `onTextChange` | `(text: string) => void` | | |
| `disabled` | `boolean` | `false` | Looks the same, takes no touches. |
| `tint` | `string` | | Caret, handles, selection. |
| `autoComplete` | `string` | | `.textContentType`, as autofill names it. |
| `inputMode` | `"text" \| "email" \| "url" \| "numeric" \| "decimal" \| "tel" \| "search"` | | `.keyboardType`. |
| `autoCapitalize` | `"none" \| "sentences" \| "words" \| "characters"` | | |
| `autoCorrect` | `boolean` | | `SecureField` passes `false`. |
| `onSubmit` | `() => void` | | Return, which also ends editing (a vertical field and an editor take it as a new line). |
| `editMenu` | `boolean` | `true` | The glass text-edit menu after a selection. |
| `name`, `id`, `autoFocus`, `onFocus`, `onBlur`, `aria-label`, `className`, `style` | | | |

`TextField` adds:

| Prop | Type | |
| --- | --- | --- |
| `title` | `string` | The placeholder (unless `prompt` is given) and what is spoken. |
| `prompt` | `string` | |
| `axis` | `"horizontal" \| "vertical"` | `vertical` grows with its text. |
| `lineLimit` | `number \| readonly [number, number]` | `.lineLimit(n)` or `.lineLimit(a...b)`. |
| `textFieldStyle` | `TextFieldStyle` | Default `"automatic"`. |
| `label` | `ReactNode` | `LabeledContent(label) { TextField }`: the label, with the field beside it. |

`SecureField` takes the shared props plus `title`, `prompt`, `textFieldStyle` and `label`. `TextEditor` adds `minHeight?: number` (`.frame(minHeight:)`, grows from there) and `height?: number` (fixed, scrolls inside).

```ts
type TextFieldStyle = "automatic" | "plain" | "roundedBorder";
type TextFieldProps; type SecureFieldProps; type TextEditorProps;
```

### `useKeyboardInset(active: boolean, root: { current: HTMLElement | null })`

While `active`, adds the on-screen keyboard's height (from `visualViewport`) to the bottom padding of the scroll view that contains `root` (a navigation page's scroller or a standalone `List`), as iOS adds it to the scroll view's inset. A laptop keyboard changes nothing. The text inputs use it themselves.

## Lists and forms

### `List` and `Form`

SwiftUI's `List` and `Form` (on iOS, a grouped list). Children are `Section`s and rows; loose rows form a section with no header. Inside a `NavigationPage` the list uses the page's scroll view, so the title, bars and edge effect are over it; alone it scrolls itself.

```tsx
<List listStyle="insetGrouped">
  <Section header="Toggle" footer="A footer explains what the section does.">
    <Toggle defaultOn><Label title="Wi-Fi" icon={<Wifi size={20} />} /></Toggle>
  </Section>
  <Section header="Rows">
    <Text subtitle="A second line">Two lines</Text>
    <LabeledContent title="Version" value="1.0" />
    <NavigationLink value="detail"><Text>Details</Text></NavigationLink>
  </Section>
</List>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `listStyle` | `ListStyle` | `"automatic"` | `.listStyle(_:)`. `automatic` is `insetGrouped`. Not on `Form`. |
| `idiom` | `"phone" \| "pad" \| "duo"` | the page's, else phone | Whose metrics to use. |
| `headerWeight` | `400 \| 600` | `600` | `.font` on the whole list reaches the headers and drops their semibold. |
| `editMode` | `"inactive" \| "active"` | `"inactive"` | `\.editMode`: minus or selection circles at the leading edge, reorder handles at the trailing one. |
| `selection` | `ReadonlySet<string>` | | `List(selection:)`, by row keys. In edit mode each row has a circle. |
| `onSelectionChange` | `(next: Set<string>) => void` | | |
| `children`, `aria-label`, `className`, `style` | | | |

```ts
type ListStyle = "automatic" | "insetGrouped" | "grouped" | "inset" | "plain" | "sidebar";
type ListProps; // the props above
```

Controls go in directly as rows, as research's demos do: `Toggle`, `Stepper`, `Slider`, `Link`, `Button`, `NavigationLink`, `Picker`, `DatePicker`, `ColorPicker`, `SegmentedPicker` and the text inputs. A `Link`, a list-row `NavigationLink` and a `Button` with no style of its own (`automatic`, `plain`, `borderless`) make the whole row the press.

### `Section`

| Prop | Type | |
| --- | --- | --- |
| `header` | `ReactNode` | `Section("Title")` or `header:`. |
| `footer` | `ReactNode` | |
| `onDelete` | `(index: number) => void` | `.onDelete`: swipe to delete and minus circles in edit mode. Remove the row from your data; it fades and the rest close up. Rows need stable `key`s. |
| `onMove` | `(from: number, to: number) => void` | `.onMove`: reorder handles in edit mode. |
| `children` | `ReactNode` | Rows. |

`type SectionProps` is exported.

### Row views

- `Text({ children, subtitle? })`: a row's text, with an optional second line.
- `Label({ title?, icon? })`: an icon (accent-colored; pass a 20 pt Lucide icon) and its title.
- `LabeledContent({ title?, value?, children? })`: a title with a trailing value (`children` overrides `value`).

### `NavigationLink` (list row)

`NavigationLink({ value: unknown, disabled?: boolean, children? })`: SwiftUI's `NavigationLink(value:)` as a list row. It draws the disclosure chevron, pushes `value` on the enclosing `NavigationStack` on release, stays highlighted beneath the new page and lets go on the way back. It only works as a row of a `List`, `Form` or `Section` (optionally wrapped in `SwipeActions`): the list reads its rows' types.

This is a different component from `NavigationStackLink`, which is a plain pressable outside lists (see [Navigation](#navigation)). Both are `NavigationLink` in the source; the package exports the list row under that name and renames the other.

### `SwipeActions`

`.swipeActions(edge:)` on a row: wrap the row view. The outermost action takes a full swipe.

```tsx
<SwipeActions
  trailing={[{ title: "Delete", role: "destructive", onAction: remove }, { title: "Pin", tint: "#FF9500" }]}
  leading={[{ title: "Mark", tint: "#34C759" }]}
>
  <NavigationLink value={item.id}><Text>{item.title}</Text></NavigationLink>
</SwipeActions>
```

```ts
type SwipeAction = { title: string; role?: "destructive"; tint?: string; icon?: ReactNode; onAction?: () => void };
type SwipeActionsProps = { trailing?: SwipeAction[]; leading?: SwipeAction[]; children?: ReactNode };
```

### List helpers

- `listBackground(style: ListStyle, scheme: "light" | "dark"): string`: the page color behind a list of that style (what a scroll edge effect fades to).
- `styleSpec(style: ListStyle, margin = 16): StyleSpec`: the layout numbers a style uses (margins, insets, corner, gaps, sticky headers). `StyleSpec` itself is not exported.
- `COLORS`: list colors per scheme, `COLORS.light` / `COLORS.dark`, each with `label`, `secondary`, `tertiary`, `separator`, `grouped`, `card`, `plain`, `highlight`, `accent`, `red`, `chevron`.
- `ListRowAction` and `type ListRowKind = "link" | "press" | null | undefined`: the hook for a component that is a row and keeps its own state. Give the component a static `listRowKind(props)` returning its kind; inside the row, `useContext(ListRowAction)` is a ref to assign what a press does. `Picker` uses it for its navigation-link style.

## Menus

### `Menu`

SwiftUI's `Menu`. A touch swells the source and opens the menu about 285 ms in; the source goes round and the panel grows out of it. A finger still down can slide on to a row and lift there to choose it.

```tsx
<Menu label="Options">
  <MenuButton title="Copy" icon={<Copy size={20} />} action={copy} />
  <MenuToggle title="Bold" isOn={bold} onChange={setBold} />
  <MenuDivider />
  <MenuSection title="Sort">
    <MenuButton title="Name" action={byName} />
  </MenuSection>
  <Submenu title="More">
    <MenuButton title="Delete" role="destructive" action={remove} />
  </Submenu>
</Menu>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `label` | `ReactNode` | | The source's label. |
| `children` | `ReactNode` | | Items as JSX (`MenuButton`, `MenuToggle`, `MenuDivider`, `MenuSection`, `Submenu`, `MenuControlGroup`). |
| `items` | `MenuNode[]` | | Items as data, instead of `children`. |
| `buttonStyle` | `ButtonStyleName \| "none"` | `"glass"` | The source button's style. `"none"` draws only `label`, with no button. |
| `tint`, `icon` | as on `Button` | | The source button's. |
| `order` | `MenuOrder` | `"automatic"` | `.menuOrder`. |
| `disabled` | `boolean` | `false` | |
| `align` | `"center" \| "trailing"` | `"center"` | Where the panel lines up with the source. |
| `renderSource` | `(props) => ReactNode` | | Draw your own source; spread the props it gets (handlers, `ref`, ARIA) on it. |
| `defaultOpen` | `boolean` | `false` | Open as soon as it can (for stills). |
| `aria-label`, `className`, `style` | | | |

`type MenuProps` is exported.

### Menu items

| Component | Props | SwiftUI |
| --- | --- | --- |
| `MenuButton` | `title: string`, `subtitle?`, `icon?: ReactNode`, `role?: "destructive" \| "cancel"`, `disabled?`, `action?: () => void`, `keepOpen?: boolean` | `Button` in a menu |
| `MenuToggle` | `title`, `subtitle?`, `icon?`, `disabled?`, `keepOpen?`, `isOn: boolean`, `onChange?: (on: boolean) => void` | `Toggle` in a menu: a check when on |
| `MenuDivider` | none | `Divider()` |
| `MenuSection` | `title?: string`, `children` | `Section(title)` |
| `Submenu` | `title: string`, `icon?`, `disabled?`, `order?: MenuOrder`, `children` | `Menu` inside a menu |
| `MenuControlGroup` | `size?: "small" \| "medium"` (default `"medium"`), `children` | `ControlGroup`: `.compactMenu` is `small`, `.menu` is `medium` |

These render nothing themselves: the menu reads them into `MenuNode` data.

```ts
type MenuNode =
  | { kind: "button"; title: string; subtitle?: string; icon?: ReactNode; role?: "destructive" | "cancel"; disabled?: boolean; action?: () => void; keepOpen?: boolean; checked?: boolean; checkable?: boolean }
  | { kind: "divider" }
  | { kind: "section"; title?: string; items: MenuNode[] }
  | { kind: "menu"; title: string; icon?: ReactNode; disabled?: boolean; items: MenuNode[]; order?: MenuOrder }
  | { kind: "group"; size: "small" | "medium"; items: MenuNode[] };

type MenuOrder = "automatic" | "fixed" | "priority";
```

### `ContextMenu`

`.contextMenu { items } preview: { preview }`. A long press lifts what it wraps out of the page; at 0.7 s the page dims and the panel grows under it.

```tsx
<ContextMenu items={items} preview={<img src={photo} width={240} />}>
  <div className="card">Hold me</div>
</ContextMenu>
```

Props: `children: ReactNode` (required), `items?: MenuNode[]` or `menu?: ReactNode` (JSX items), `preview?: ReactNode`, `disabled?: boolean`, `aria-label`, `style`, `className`.

### `MenuPicker`

`Picker(selection:) { }.pickerStyle(.menu)`: the value and an up-down chevron in the accent color; the menu checks the selection.

```tsx
<MenuPicker options={[{ value: "v", title: "Vanilla" }, { value: "c", title: "Chocolate" }]} selection={flavor} onChange={setFlavor} aria-label="Flavor" />
```

Props: `options: PickerOption<T>[]`, `selection: T`, `onChange?: (value: T) => void`, `tint?: string`, `order?: MenuOrder` (default `"fixed"`), `disabled?: boolean`, `aria-label`.

```ts
type PickerOption<T> = { value: T; title: string; icon?: ReactNode; disabled?: boolean };
```

### `MenuAnchor`

A menu on any source you draw. `children` is a render function that gets the source props to spread on your element.

```tsx
<MenuAnchor items={items} align="trailing">
  {(source) => <button {...source}>More</button>}
</MenuAnchor>
```

Props: `items: MenuNode[]`, `children: (source) => ReactNode`, `order?` (default `"automatic"`), `align?` (default `"center"`), `disabled?`, `aria-label`, and options for a menu that grows out of something larger than its source: `anchor?: RefObject<HTMLElement | null>`, `openAfter?: number` (ms from touch-down), `onMorph?: () => void`, `keepFocus?: boolean`, `fadeOut?: boolean`.

## Navigation

### `NavigationStack`, `NavigationPage`

SwiftUI's `NavigationStack` with `.navigationDestination(for:)`. Pages are `NavigationPage` elements: `root` is the first, and `destination` turns a pushed value into the next. Push with a list-row `NavigationLink`, `NavigationStackLink`, or `useNavigation().push`.

```tsx
const destination = (id: number) => (
  <NavigationPage title={`Detail ${id}`} titleDisplayMode="inline">
    <List>…</List>
  </NavigationPage>
);

<NavigationStack
  idiom="phone"
  destination={destination as never}
  root={
    <NavigationPage
      title="Title"
      toolbar={
        <>
          <ToolbarItem placement="topBarLeading" title="Cancel" />
          <ToolbarItem title="Add" icon={Plus} onAction={add} />
        </>
      }
    >
      <List>
        <NavigationLink value={1}><Text>Row 1</Text></NavigationLink>
      </List>
    </NavigationPage>
  }
/>
```

`destination` is typed `(value: never) => ...`, so a typed function needs a cast, as above.

`NavigationStack` props:

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `root` | `ReactElement<NavigationPageProps>` | required | The root `NavigationPage`. |
| `destination` | `(value: never) => ReactElement<NavigationPageProps>` | | The page of a pushed value. |
| `path` | `unknown[]` | | SwiftUI's `path`: controlled if given. |
| `onPathChange` | `(path: unknown[]) => void` | | |
| `idiom` | `"phone" \| "pad" \| "duo"` | `"phone"` | |
| `metrics` | `Metrics` | the idiom's | Bar metrics of this window (see `phoneMetrics`, `padMetrics`, `duoMetrics`, `useSheetMetrics`). |
| `tabBar` | `"top" \| "bottom"` | | The stack is under a `TabView`'s bar: `top` (iPad) moves the root title and edge effect for the tab bar. |
| `backIcon` | Lucide icon component | Lucide chevron | The back button's glyph. `SystemBackChevron` is the stock one. |
| `inlineTitleOffset` | `number` | `0` | Shifts the inline title (pt), for apps that swap the system font. |
| `className`, `style` | | | |

`NavigationPage` props (it renders nothing itself; the stack reads them):

| Prop | Type | |
| --- | --- | --- |
| `title` | `string` | `.navigationTitle`. |
| `subtitle` | `string` | `.navigationSubtitle`. |
| `titleDisplayMode` | `TitleDisplayMode` | `.navigationBarTitleDisplayMode`. |
| `scrollEdgeEffectStyle` | `ScrollEdgeEffectStyle` | `.scrollEdgeEffectStyle(_:for:)`. |
| `scrollEdgeEffectHidden` | `boolean` | `.scrollEdgeEffectHidden`. |
| `toolbar` | `ReactNode` | `.toolbar { }`: `ToolbarItem`, `ToolbarItemGroup`, `ToolbarSpacer`. |
| `searchable` | `boolean` | `.searchable`: reserves the search field's place and look. |
| `backButtonHidden` | `boolean` | `.navigationBarBackButtonHidden`. |
| `background` | `string` | Color behind the content; default the system background. |
| `backdrop` | `ReactNode` | Behind the content, fixed while the content scrolls. |
| `children` | `ReactNode` | The page's content. |

```ts
type TitleDisplayMode = "automatic" | "inline" | "large";
type ScrollEdgeEffectStyle = "automatic" | "soft" | "hard";
type NavigationStackProps; type NavigationPageProps;
```

### Toolbar items

All three render nothing themselves; `NavigationPage` reads them from `toolbar`. `placement` is one of `"topBarLeading" | "topBarTrailing" | "principal" | "bottomBar" | "status"` (the type itself is not exported); the default is `"topBarTrailing"`.

- `ToolbarItem`: `placement?`, `title?: string` (the title, or the accessibility label with an icon), `icon?` (Lucide icon component), `onAction?: () => void`, `disabled?: boolean`, `tint?: string`, `prominent?: boolean` (`.buttonStyle(.borderedProminent)`), `sharedBackground?: boolean` (`false` is `.sharedBackgroundVisibility(.hidden)`), `id?: string` (stable across pages, so a kept item morphs instead of crossfading; default its title), `menu?: MenuNode[]` (a touch opens this menu).
- `ToolbarItemGroup`: `placement?`, `children` (items). Items inside take the group's placement.
- `ToolbarSpacer`: `sizing?: "flexible" | "fixed"`, `placement?`.

### `NavigationStackLink`

`NavigationStackLink({ value: unknown, children?, style?, className? })`: SwiftUI's `NavigationLink(value:)` outside a list. Renders a `<button>` that pushes `value` on the enclosing stack on click. In research's source this is `NavigationLink` in `navigation/NavigationStack`; the package exports it as `NavigationStackLink` because the list row (`NavigationLink`, above) owns that name. Inside a `List`, use the list-row `NavigationLink`.

### Hooks

- `useNavigation()`: `{ push(value: unknown): void; pop(): void; path: unknown[] } | null`. SwiftUI's `\.dismiss` (`pop`) and path access, from inside a stack's page.
- `useNavigationPage()`: the page a component is in, or `null`: `{ setBackground(color: string | null): void; idiom: "phone" | "pad" | "duo"; width: number; trailingInset: number }`. A `List` uses it to take the page's scroll view and set the background.

### `SystemBackChevron`

`SystemBackChevron({ size = 24 })`: a stock app's back chevron, as an SVG in `currentColor`. Pass it as `backIcon`.

### `EdgeEffect`

The scroll edge effect on its own: content under a bar gets a variable blur and the page's background laid over it.

Props: `edge?: "top" | "bottom"` (default `"top"`), `style: EdgeStyle`, `height: number`, `background: string` (the page color), `scheme: "light" | "dark"`. Nothing between it and the content may be a backdrop root (no opacity, mask or filter).

```ts
type EdgeStyle = "hard" | "soft" | "blur";
```

### Bar metrics

`type Metrics` holds a window's bar geometry (safe top, bar and item heights, side margins, gaps, large title, bottom bar, search placement, the Duo's column). Values for each device:

- `PHONE: Metrics`: iPhone with the default system UI.
- `phoneMetrics(ui?: SystemUI): Metrics`: iPhone for the given status bar and cutout switches.
- `padMetrics(fullScreen: boolean, ui?: SystemUI): Metrics`: iPad full screen, or a window (leading items past the window controls).
- `duoMetrics(screen: "outer" | "innerLandscape" | "innerPortrait", ui?: SystemUI): Metrics`: the iPhone Duo's screens.

## Pickers

### `Picker` and `pickerDestination`

SwiftUI's `Picker(_:selection:)` over string options, with `.pickerStyle`.

```tsx
<Picker title="Flavor" options={FLAVORS} selection={flavor} onChange={setFlavor} pickerStyle="segmented" />
<Picker title="Menu Picker" options={FLAVORS} defaultSelection="Chocolate" pickerStyle="menu" />
<Picker title="Navigation Picker" options={FLAVORS} pickerStyle="navigationLink" />
<Picker title="Flavor" options={FLAVORS} pickerStyle="wheel" />
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `title` | `string` | required | The label. |
| `options` | `string[]` | required | |
| `selection` | `string` | | Controlled. Leave it out and it keeps its own, from `defaultSelection`. |
| `defaultSelection` | `string` | first option | |
| `onChange` | `(v: string) => void` | | |
| `pickerStyle` | `PickerStyle` | `"automatic"` | `segmented` is a `SegmentedPicker`, `menu` (and `automatic`) a labeled row with a `MenuPicker`, `wheel` a `Wheel`, `navigationLink` a row that pushes a list of the options. |
| `disabled` | `boolean` | `false` | |
| `tint` | `string` | | The menu style's color. |

```ts
type PickerStyle = "automatic" | "segmented" | "menu" | "navigationLink" | "wheel";
```

A `navigationLink` picker must be a row of a `List`/`Form` inside a `NavigationStack`, and the stack's `destination` must try `pickerDestination` first:

```tsx
const destination = useCallback((value: unknown) => pickerDestination(value) ?? <NavigationPage title="Detail" />, []);
<NavigationStack destination={destination as never} root={…} />
```

`pickerDestination(value: unknown): ReactElement<NavigationPageProps> | null` returns the options page for a picker's pushed value, or `null` for your own values.

### `DatePicker`

`DatePicker(_:selection:in:displayedComponents:)` with `.datePickerStyle`. `compact` (and `automatic`) is a label and pills that pop up a calendar or a time wheel; `graphical` the calendar in place; `wheel` the columns in place. Names, order and clock come from `locale` through `Intl`. In a `List` or `Form`, give it directly as a row.

```tsx
<DatePicker selection={date} onChange={setDate}><Text>Date &amp; Time</Text></DatePicker>
<DatePicker selection={date} onChange={setDate} displayedComponents="date" datePickerStyle="graphical"><Text>Calendar</Text></DatePicker>
<DatePicker selection={date} onChange={setDate} displayedComponents="hourAndMinute" datePickerStyle="wheel" locale="en-US"><Text>Time</Text></DatePicker>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `children` | `ReactNode` | | The label. |
| `label` | `ReactNode` | | The label, if not `children`. |
| `selection` | `Date` | | Controlled. |
| `defaultSelection` | `Date` | now | |
| `onChange` | `(d: Date) => void` | | |
| `displayedComponents` | `DatePickerComponents` | `"dateAndTime"` | |
| `datePickerStyle` | `DatePickerStyle` | `"automatic"` | |
| `in` | `{ min?: Date; max?: Date }` | | |
| `disabled` | `boolean` | `false` | |
| `labelsHidden` | `boolean` | `false` | |
| `locale` | `string` | the browser's | BCP 47. |
| `now` | `Date` | | "Today", for the calendar's highlighted day. |
| `tint` | `string` | | |
| `style`, `className` | | | |

`firstLayout?: boolean` also exists, only for comparing a graphical row with an iOS capture.

```ts
type DatePickerComponents = "date" | "hourAndMinute" | "dateAndTime";
type DatePickerStyle = "automatic" | "compact" | "graphical" | "wheel";
```

### `ColorPicker`

`ColorPicker(_:selection:supportsOpacity:)`: a label and the well, whose sheet (a popover on an iPad-width window) has the grid, the spectrum and the sliders. In a `List` or `Form`, give it directly as a row.

```tsx
<ColorPicker selection={color} onChange={setColor}><Text>Color</Text></ColorPicker>
```

Props: `children?` (label), `selection?: string`, `defaultSelection?: string`, `onChange?: (color: string) => void`, `supportsOpacity?: boolean` (default `true`), `disabled?` (default `false`), `labelsHidden?` (default `false`), `style`, `className`. Colors are `#RRGGBB[AA]`, or `color(display-p3 ...)` past sRGB.

### `Calendar`

The graphical date picker's month view on its own: swiped or stepped by its arrows; its title opens month and year wheels.

Props: `selection: Date`, `onChange: (d: Date) => void`, `today: Date`, `locale: string` (all required), `layout?: CalendarLayout` (default `"inline"`), `min?: Date`, `max?: Date`, `tint?: string`, `wheelBox?: { x: number; y: number; width: number }` (where the month and year wheels sit), `footer?: ReactNode`, `style?`.

```ts
type CalendarLayout = "inline" | "popup" | "regular" | "duo";
```

### `Wheel` and `TimeWheel`

`Wheel` is the wheel picker itself, `.datePickerStyle(.wheel)`'s columns and `.pickerStyle(.wheel)`'s. It follows a finger or a mouse every frame; a scroll wheel moves it too.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `columns` | `WheelColumn[]` | required | |
| `values` | `Record<string, number>` | required | Each column's row, by column `id`. |
| `onChange` | `(id: string, index: number, from: number) => void` | required | A column came to rest on a row (and the row it left). |
| `onCommit` | `() => void` | | What is under the band changed while moving. |
| `width` | `number` | required | |
| `height`, `center` | `number` | measured defaults | |
| `row` | `number` | 32 | Row pitch: 32 in a date picker, 30 in a `Picker`. |
| `bandInset` | `number` | measured default | The band's inset from the sides. |
| `fontSize` | `number` | date picker sizes | |
| `disabled`, `style`, `aria-label` | | | |

```ts
type WheelColumn = {
  id: string;
  x: [number, number];       // left of the rows: [outside the band, in it]
  width: [number, number];   // their width: [outside the band, in it]
  before?: (index: number) => string;
  lone?: { index: number; end: number };
  min?: number;              // rows run from min to max; absent for looping and date columns
  max?: number;
  text: (index: number) => string;
  loop?: number;             // a looping column's period
  enabled?: (index: number) => boolean; // rows that cannot be picked read gray
  align: "left" | "right" | "center";
  label: string;             // the column's accessible label
  valueText: (index: number) => string; // spoken value
};
```

`TimeWheel({ value: Date, onChange: (d: Date) => void, locale: string, width: number, height?, center?, disabled? })` is a `Wheel` with the hour, minute and (for 12-hour locales) period columns.

## Presentation

Alerts, dialogs and popovers are portals over the page with a dim, focus kept inside and Escape handling. They are controlled: render them with `isPresented` and close them in `onDismiss`.

### `Alert`

`.alert(title, isPresented:) { actions } message: { message }`. Centered in the safe area over a dim; refuses touches outside; Escape takes its cancel button if it has one.

```tsx
<Alert
  title="Delete Item?"
  message="This cannot be undone."
  actions={[{ title: "Cancel", role: "cancel" }, { title: "Delete", role: "destructive", action: remove }]}
  isPresented={open}
  onDismiss={() => setOpen(false)}
/>
```

Props: `title: string`, `message?: string`, `actions?: PresentationAction[]` (default one "OK"), `field?: { placeholder: string; value: string; onChange: (value: string) => void }` (a text field in the alert), `isPresented: boolean`, `onDismiss?: () => void`, `glass?: { frostSize?: number; tableSize?: number }` (fitting).

### `ConfirmationDialog`

`.confirmationDialog(title, isPresented:, titleVisibility:)`: a bubble pointing at `source`. A tap outside dismisses; a `cancel` action is not drawn, Escape does it.

Props: `title: string`, `titleVisibility?: "visible" | "hidden" | "automatic"` (default `"automatic"`; the title shows only with `"visible"`), `message?: string`, `actions: PresentationAction[]`, `source?: RefObject<HTMLElement | null> | Frame` (an element, or a frame in the window), `isPresented`, `onDismiss?`, `glass?`.

### `Popover`

`.popover(isPresented:, arrowEdge:) { content }`: a bubble sized to its content, pointing at `source`. A tap outside dismisses.

```tsx
const anchor = useRef<HTMLButtonElement>(null);
<button ref={anchor} onClick={() => setOpen(true)}>Show</button>
<Popover source={anchor} isPresented={open} onDismiss={() => setOpen(false)}>
  <div style={{ padding: 16 }}>Hello from a popover</div>
</Popover>
```

Props: `children: ReactNode`, `source?: RefObject<HTMLElement | null> | Frame`, `arrowEdge?: "top" | "bottom" | "leading" | "trailing"`, `compactAdaptation?: "popover" | "none" | "sheet" | "automatic"` (default `"popover"`; on a phone or the Duo's outer screen, `sheet` or `automatic` presents the content in a large `Sheet` instead), `minTop?: number`, `isPresented`, `onDismiss?`, `glass?`.

```ts
type PresentationAction = { title: string; role?: "destructive" | "cancel"; action?: () => void };
type Frame = { x: number; y: number; width: number; height: number };
```

### `PresentationRoot` and `usePresentationEnvironment`

Where presentations of everything inside go: the idiom and the window they center in. Without one, the browser window is the window, and its width picks phone (under 668) or iPad.

```tsx
<PresentationRoot idiom="phone" window={{ x: 0, y: 0, width: 402, height: 874 }} root={frameElement}>
  {children}
</PresentationRoot>
```

Props: `idiom?: Idiom`, `window?: { width: number; height: number; x: number; y: number } | null`, `root?: HTMLElement | null` (portal into this element instead of `document.body`), `children` (required). Unset props inherit from an outer root.

`usePresentationEnvironment()` returns `{ idiom: Idiom; window: { width; height; x; y } | null; root: HTMLElement | null }`, with `window` tracking the browser window when none was given. `type PresentationEnvironment` describes the context value.

```ts
type Idiom = "phone" | "pad" | "duoOuter" | "duoInner";
```

`roomOf(idiom: Idiom, w: number, h: number)` returns where a bubble may go in a window of that size: `{ minX, maxX, minY, maxY, maxHeight, panelTop, panelBottom }`.

### Lower-level presentation pieces

- `PresentationLayer({ scheme, dim, phase, onOutside, frame, root, children })`: the portal, dim and scrim the presentations share. `phase` is `"closed" | "rehearsing" | "opening" | "open" | "closing"`; it renders nothing when closed.
- `usePresentation(panel, isPresented, onFrame, inSpring, outSpring, afterOpen, afterClose, rehearsal)`: runs one presentation's phases (waits for its glass, runs the entry spring, then the exit) and returns the current phase. Springs are `{ response: number; damping: number }`.
- `VibrantFill({ scheme, style?, className? })` and `VibrantText({ scheme, ink, size, weight, lineHeight, children: string, style?, className? })`: the glass panels' vibrant inks, drawn as backdrop color matrices of what is under them. `ink` is `"fill" | "secondary" | "destructive"`.

## Segmented picker

### `SegmentedPicker`

`Picker(...).pickerStyle(.segmented)`, with a glass thumb that lifts under a finger and can be dragged between segments.

```tsx
<SegmentedPicker
  aria-label="View"
  segments={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]}
  selection={view}
  onChange={setView}
/>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `segments` | `Segment<T>[]` | required | |
| `selection` | `T` | | Controlled. Leave it out and it keeps its own, from `defaultSelection`. |
| `defaultSelection` | `T` | | |
| `onChange` | `(value: T) => void` | | After the lift that changes it, never during a drag. |
| `disabled` | `boolean` | `false` | The whole control at alpha 0.5. |
| `fixed` | `boolean` | `false` | `.fixedSize()`: as wide as its labels need. |
| `controlSize` | `"mini" \| "small" \| "regular" \| "large" \| "extraLarge"` | | 32 pt tall, 49 for `large` and `extraLarge`. |
| `tint` | `string` | | Accepted and ignored, as on iOS 27.2. |
| `aria-label`, `id`, `className`, `style` | | | |

```ts
type Segment<T> = {
  value: T;              // .tag
  label?: string;        // with an icon too, the title alone is drawn
  icon?: ReactNode;      // a 17 pt Lucide icon
  disabled?: boolean;
  "aria-label"?: string; // for an icon
};
type SegmentedPickerProps<T>;
```

`SEGMENTED_COLORS`: `{ light, dark }`, each `{ track, thumb, label, off }`.

## Sheet

### `Sheet`

`.sheet(isPresented:) { content }` with its presentation modifiers. A touch drives it directly every frame. Below `large` it is glass and, on a phone, floats; `large` is opaque and fills the width. Sheets nest: a `Sheet` inside a sheet's content presents over it.

```tsx
<Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={["medium", "large"]} aria-label="Details">
  <SheetContent />
</Sheet>
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `isPresented` | `boolean` | required | |
| `onDismiss` | `() => void` | | |
| `detents` | `Detent[]` | `["large"]` | `.presentationDetents`. |
| `selectedDetent` | `number` | `0` | Index in `detents` it opens at. |
| `onSelectedDetentChange` | `(index: number) => void` | | |
| `dragIndicator` | `"automatic" \| "visible" \| "hidden"` | `"automatic"` | `automatic` shows it with more than one detent. |
| `cornerRadius` | `number` | | `.presentationCornerRadius`. |
| `background` | `string` | | `.presentationBackground`: a color instead of the glass and the opaque look. |
| `interactiveDismissDisabled` | `boolean` | `false` | |
| `contentInteraction` | `"automatic" \| "resizes" \| "scrolls"` | `"automatic"` | `resizes` (the default behavior) has a drag in the content resize the sheet until the largest detent. |
| `sizing` | `Sizing` | `"automatic"` | `.presentationSizing`: on a regular-width window, what it is with no detents. |
| `motionQuality` | `"full" \| "fast"` | `"full"` | `fast` drops the sheet lens and bar-button glass while it is dragged or springing; both return on the first still frame. |
| `aria-label` | `string` | `"Sheet"` | |
| `children` | `ReactNode` | | |

`glass?: { frostSize?: number; tableSize?: number; tintAmount?: number }` is also accepted, for fitting.

```ts
type Detent = "medium" | "large" | { fraction: number } | { height: number };
type Sizing = "automatic" | "form" | "page" | { fittedHeight: number };
type SheetProps;
```

### `FullScreenCover`

`.fullScreenCover(isPresented:)`. Props: `isPresented: boolean`, `onDismiss?`, `background?: string`, `children?`, `aria-label` (default `"Cover"`).

### `useSheetMetrics(): Metrics`

The bar metrics inside the sheet this is in (phone metrics outside any sheet). Give a `NavigationStack` inside a sheet `metrics={useSheetMetrics()}`.

### `CloseGlyph`, `ConfirmGlyph`

`({ size = 24 })`: the glyphs of `Button(role: .close)` and `.confirm`, as SVGs in `currentColor`.

## Slider

### `Slider`

SwiftUI's `Slider`, with the glass thumb that lifts under a finger.

```tsx
<Slider value={volume} onChange={setVolume} aria-label="Volume" minimumValueLabel={<Volume size={20} />} maximumValueLabel={<Volume2 size={20} />} />
<Slider defaultValue={5} in={[0, 10]} step={1} aria-label="Brightness" />
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `value` | `number` | | Controlled. Leave it out and it keeps its own, from `defaultValue`. |
| `defaultValue` | `number` | | |
| `onChange` | `(value: number) => void` | | Per frame of a drag and of the run-on after it. |
| `in` | `[number, number]` | `[0, 1]` | |
| `step` | `number` | | Ticks at every step come with it. |
| `neutralValue` | `number` | | The fill runs from here to the thumb. |
| `enabledBounds` | `[number, number]` | | Only the upper bound stops a drag, as on iOS 27.2. |
| `ticks` | `number[]` | | Marks at these values. |
| `label`, `currentValueLabel` | `string` | | Spoken only. |
| `minimumValueLabel`, `maximumValueLabel` | `ReactNode` | | |
| `onEditingChanged` | `(editing: boolean) => void` | | `true` at the first change of a drag, `false` when the value has stopped. |
| `tint` | `string` | accent | |
| `disabled` | `boolean` | `false` | |
| `thumbHidden` | `boolean` | `false` | `.sliderThumbVisibility(.hidden)`. |
| `animated` | `boolean` | `false` | A new `value` from outside springs there instead of jumping. |
| `idiom` | `"phone" \| "pad" \| "duo"` | `"phone"` | Whose feel to match (an iPad's pan holds a moment longer). |
| `aria-label`, `id`, `className`, `style` | | | |

`SLIDER_COLORS`: `{ light, dark }`, each `{ tint, track, tick, label }`. `type SliderProps` is exported.

## Switch

### `Toggle` (alias `Switch`)

SwiftUI's `Toggle` with the switch style. `Switch` is the same component.

```tsx
<Toggle defaultOn>
  <Label title="Wi-Fi" icon={<Wifi size={20} />} />
</Toggle>
<Toggle isOn={airplane} onChange={setAirplane}>Airplane Mode</Toggle>
<Switch isOn={on} onChange={setOn} labelsHidden aria-label="Enabled" />
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `isOn` | `boolean` | | Controlled. Leave it out and it keeps its own, from `defaultOn`. |
| `defaultOn` | `boolean` | `false` | |
| `onChange` | `(isOn: boolean) => void` | | On release, never during a drag. |
| `tint` | `string` | system green | The on color. |
| `disabled` | `boolean` | `false` | |
| `children` | `ReactNode` | | The label, at the leading edge; the switch at the trailing one. |
| `labelsHidden` | `boolean` | `false` | The label is only spoken. |
| `idiom` | `"phone" \| "pad" \| "duo"` | `"phone"` | Whose feel to match (an iPad's pan has a gate). |
| `aria-label`, `id`, `className`, `style` | | | |

`SWITCH_COLORS`: `{ light, dark }`, each `{ on, off, label }`. `type ToggleProps` is exported.

## System UI

For pages that draw a whole device screen (a phone frame), the library can draw the status bar and camera cutout and keep their room in the safe area that bars, sheets, menus and alerts lay out against.

### `setSystemUI` and `useSystemUI`

```tsx
setSystemUI({ ...DEFAULT_SYSTEM_UI, statusBar: true, cutout: "hidden" });
```

- `setSystemUI(ui: SystemUI)`: changes the switches for everything on the page (a page holds one screen). Call it before rendering what reads it.
- `useSystemUI(): SystemUI`: the current switches; re-renders on change. The server render has the defaults.
- `DEFAULT_SYSTEM_UI`: `{ statusBar: true, cutout: "on" }`.

```ts
type SystemUI = {
  statusBar: boolean;     // drawn, and its room kept
  cutout: CutoutMode;
  envTop?: number;        // the browser's env(safe-area-inset-top) on a real device
};
type CutoutMode = "on" | "hidden" | "off"; // on: drawn and room kept; hidden: room kept (a real device has its own); off: neither
type Pose = "phone" | "pad" | "padWindow" | "duoOuter" | "duoInnerLandscape" | "duoInnerPortrait";
type Insets = { top: number; bottom: number; leading: number; trailing: number };
```

### `StatusBar` and `CameraCutout`

- `StatusBar({ pose: Pose, scheme: "light" | "dark", cutout: CutoutMode, width: number, time?: string, appName?: string, signal?: Signal })`: the status bar iOS draws over an app. No glass, takes no touch, above whatever is presented. `appName` shows at widths of 480 and up. An iPad window draws nothing.
- `CameraCutout({ pose: Pose, mode: CutoutMode, width: number })`: the camera cutout, solid black, above everything. `hidden` and `off` draw nothing.

```ts
type Signal = "full" | "none"; // default "full"
```

### `useEnvInsets(enabled: boolean)`

The browser's `env(safe-area-inset-*)` in pt, as `{ top, left, bottom, right }`, re-read on resize while `enabled`. Starts at zero.

## Tab view

### `TabView`, `Tab`, `TabSection`

SwiftUI's `TabView` with Liquid Glass bars. The selected tab's content fills the view and the bar floats over it. On an iPad-sized view it lays out as iPadOS does: the bottom bar under 668 pt wide, the top bar or sidebar above.

```tsx
const [selection, setSelection] = useState("home");

<TabView selection={selection} onSelectionChange={setSelection}>
  <Tab value="home" title="Home" icon={<House size={24} />}>
    <HomeStack />
  </Tab>
  <Tab value="library" title="Library" icon={<Library size={24} />} badge={3}>
    <LibraryStack />
  </Tab>
  <TabSection title="Collections">
    <Tab value="favorites" title="Favorites" icon={<Heart size={24} />}>…</Tab>
  </TabSection>
  <Tab value="search" title="Search" icon={<Search size={24} />} role="search">…</Tab>
</TabView>
```

A `NavigationStack` inside a tab can pass `tabBar` (`"bottom"`, or `"top"` under an iPad's top bar) so its titles and edge effects sit right with the bar.

`TabView` props:

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `selection` | `V extends string \| number` | required | The selected tab's `value`. |
| `onSelectionChange` | `(value: V) => void` | | |
| `children` | `ReactNode` | required | `Tab`s and `TabSection`s. |
| `tabViewStyle` | `TabViewStyle` | `"automatic"` | `.tabViewStyle(_:)`. |
| `minimizeBehavior` | `TabBarMinimizeBehavior` | `"automatic"` | `.tabBarMinimizeBehavior(_:)`. iPhone only. |
| `bottomAccessory` | `ReactNode` | | `.tabViewBottomAccessory { }`. |
| `defaultTabBarPlacement` | `TabBarPlacement` | `"automatic"` | iPhone Duo: on the inner screen `sidebar` (with `sidebarAdaptable`) floats a sidebar. |
| `idiom` | `TabViewIdiom` | `"auto"` | The device to lay out as. Size comes from the TabView's own box. `auto`: a resizable browser window is an iPad window. |
| `safeAreaInsets` | `Partial<{ top: number; left: number; bottom: number; right: number }>` | iPad full screen | The window's safe-area insets (pt). Full screen: 32 top, 20 bottom; a window: 10 and 10. |
| `customization` | `boolean` | `false` | `.tabViewCustomization`: the sidebar's Edit button and holding a top-bar cell to customize. |
| `sidebarFocus` | `boolean` | | The selected sidebar row as focused (blue) or not (gray). |
| `className`, `style` | | | |

`debugCellWidths?: number[]` and `debugEditing?: boolean` exist only for comparisons with iOS captures.

`Tab` props (it renders nothing itself; `children` is the tab's content):

| Prop | Type | |
| --- | --- | --- |
| `value` | `string \| number` | Required. |
| `title` | `string` | Required. |
| `icon` | `ReactNode` | Required. A 24 pt icon (a Lucide icon), drawn in `currentColor`. |
| `badge` | `number \| string` | `.badge(_:)`. `0` and `""` hide it. |
| `role` | `"search"` | `Tab(role: .search)`. |
| `customizationId` | `string` | `.customizationID(_:)`. |
| `customizationBehavior` | `TabCustomizationBehavior` | `disabled` is a bare row and a dimmed bar item; `reorderable` cannot be hidden. |
| `tabPlacement` | `"automatic" \| "pinned" \| "sidebarOnly" \| "optional"` | `.tabPlacement(_:)`. `optional` starts off the bar. |
| `defaultVisibility` | `"automatic" \| "hidden"` | `.defaultVisibility(.hidden, for: .tabBar)`: starts off the bar, in the sidebar. |
| `sidebarItem` | `TabSidebarItem` | Extra sidebar row features. |
| `children` | `ReactNode` | The tab's content. |

`TabSection` props: `title: string` (required), `customizationId?: string`, `tabPlacement?: "automatic" | "sidebarOnly"`, `children` (tabs).

```ts
type TabViewStyle = "automatic" | "sidebarAdaptable" | "tabBarOnly";
type TabBarMinimizeBehavior = "automatic" | "onScrollDown" | "onScrollUp" | "never";
type TabBarPlacement = "automatic" | "sidebar" | "tabBar";
type TabViewIdiom = "auto" | "phone" | "pad" | "duo";
type TabCustomizationBehavior = "automatic" | "reorderable" | "disabled";
type TabSidebarItem = {
  onDelete?: () => void;    // the red minus in Edit mode; called once the row has gone
  thumbnail?: string;       // the row's image URL, in place of the icon
  wraps?: boolean;          // long titles wrap to two lines
  locked?: boolean;         // a lock accessory
  fixedInSection?: boolean; // no reorder control
};
type TabItem = Omit<TabProps, "children"> & { content: ReactNode; section?: string; sectionPlacement?: "automatic" | "sidebarOnly" };
type TabProps<V>; type TabSectionProps; type TabViewProps<V>;
```

`TabItem` is the flattened form `TabView` reads its children into.

## Low-level and support exports

These are exported because research's own app uses them. Most apps will not need them.

### Color space: `SrgbFilter`, `SrgbBlend`, `useFilterSpace`

- `useFilterSpace(): "srgb" | "p3"`: the space backdrop filters run in on this display (`(color-gamut: p3)`). `"srgb"` on the server and in the first render.
- `SrgbFilter`: an SVG `<filter>` (takes `SVGProps<SVGFilterElement>`) whose primitives run in sRGB whatever the display: on a P3 display the backdrop is converted to sRGB before `children` and back after. `children` must read the backdrop as the default input, not `SourceGraphic`.
- `SrgbBlend({ active: boolean, live?: boolean, style?, children })`: children blended in sRGB on a P3 display, between a backdrop layer that converts what is under the box to sRGB and one that converts it back. Off (or on an sRGB display) it renders the children alone. The children must be positioned, and nothing between it and the page may be a backdrop root (opacity, filter, mask, clip-path). `live`: comes and goes with a touch, never baked.

### Exported constants

| Name | What |
| --- | --- |
| `COLORS` | List colors per scheme (see [List helpers](#list-helpers)). |
| `SEGMENTED_COLORS` | Segmented control colors per scheme. |
| `SLIDER_COLORS` | Slider colors per scheme. |
| `SWITCH_COLORS` | Switch colors per scheme. |
| `PHONE` | iPhone bar `Metrics`. |
| `DEFAULT_SYSTEM_UI` | `{ statusBar: true, cutout: "on" }`. |

### Index of exports

| Group | Values | Types |
| --- | --- | --- |
| Setup | `GlassProvider`, `useGlassSettings` | `GlassSettings` |
| Glass | `GlassEffect`, `GlassEffectContainer`, `useGlassContainer`, `GlassGroup`, `OutOfGlassGroup`, `useGlassGroup`, `SrgbBlend`, `SrgbFilter`, `useFilterSpace`, `BakeProvider`, `useBakeRoot` | `Glass`, `GlassShape`, `CornerStyle`, `GlassAnimation`, `GlassTransition`, `GroupApi`, `GroupMemberSpec` |
| Buttons | `Button`, `usePixelScale` | `ButtonProps`, `ButtonStyleName`, `ButtonRole`, `BorderShape`, `ControlSize` |
| Controls | `Gauge`, `Link`, `openLink`, `ProgressView`, `Stepper` | `GaugeProps`, `GaugeStyle`, `LinkProps`, `ProgressViewProps`, `StepperProps` |
| Input | `TextField`, `SecureField`, `TextEditor`, `useKeyboardInset` | `TextFieldProps`, `SecureFieldProps`, `TextEditorProps`, `TextFieldStyle` |
| Lists | `List`, `Form`, `Section`, `Text`, `Label`, `LabeledContent`, `NavigationLink`, `SwipeActions`, `ListRowAction`, `listBackground`, `styleSpec`, `COLORS` | `ListProps`, `ListStyle`, `ListRowKind`, `SectionProps`, `SwipeAction`, `SwipeActionsProps` |
| Menus | `Menu`, `MenuButton`, `MenuToggle`, `MenuDivider`, `MenuSection`, `Submenu`, `MenuControlGroup`, `ContextMenu`, `MenuPicker`, `MenuAnchor` | `MenuProps`, `MenuNode`, `MenuOrder`, `PickerOption` |
| Navigation | `NavigationStack`, `NavigationPage`, `NavigationStackLink`, `ToolbarItem`, `ToolbarItemGroup`, `ToolbarSpacer`, `SystemBackChevron`, `useNavigation`, `useNavigationPage`, `EdgeEffect`, `PHONE`, `phoneMetrics`, `padMetrics`, `duoMetrics` | `NavigationStackProps`, `NavigationPageProps`, `TitleDisplayMode`, `ScrollEdgeEffectStyle`, `EdgeStyle`, `Metrics` |
| Pickers | `Picker`, `pickerDestination`, `DatePicker`, `TimeWheel`, `ColorPicker`, `Calendar`, `Wheel` | `PickerStyle`, `DatePickerComponents`, `DatePickerStyle`, `CalendarLayout`, `WheelColumn` |
| Presentation | `Alert`, `ConfirmationDialog`, `Popover`, `usePresentation`, `PresentationRoot`, `PresentationLayer`, `usePresentationEnvironment`, `VibrantFill`, `VibrantText`, `roomOf` | `PresentationAction`, `PresentationEnvironment`, `Frame`, `Idiom` |
| Segmented | `SegmentedPicker`, `SEGMENTED_COLORS` | `Segment`, `SegmentedPickerProps` |
| Sheet | `Sheet`, `FullScreenCover`, `useSheetMetrics`, `CloseGlyph`, `ConfirmGlyph` | `SheetProps`, `Detent`, `Sizing` |
| Slider | `Slider`, `SLIDER_COLORS` | `SliderProps` |
| Switch | `Toggle`, `Switch`, `SWITCH_COLORS` | `ToggleProps` |
| System UI | `StatusBar`, `CameraCutout`, `useSystemUI`, `setSystemUI`, `DEFAULT_SYSTEM_UI`, `useEnvInsets` | `Signal`, `SystemUI`, `CutoutMode`, `Insets`, `Pose` |
| Tab view | `TabView`, `Tab`, `TabSection` | `TabViewProps`, `TabProps`, `TabSectionProps`, `TabItem`, `TabSidebarItem`, `TabViewStyle`, `TabBarMinimizeBehavior`, `TabBarPlacement`, `TabCustomizationBehavior`, `TabViewIdiom` |

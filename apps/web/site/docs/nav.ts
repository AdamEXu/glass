export type DocLink = { slug: string; title: string; summary: string; soon?: boolean };
export type DocGroup = { title: string; items: DocLink[] };

export const DOCS: DocGroup[] = [
  {
    title: "Start",
    items: [
      { slug: "", title: "Getting started", summary: "Install the package, add the provider, and set it up for Next, Vite or Electron." },
      { slug: "swiftui", title: "SwiftUI mapping", summary: "Every SwiftUI modifier and view this library covers, and its prop." },
    ],
  },
  {
    title: "Core",
    items: [
      { slug: "glass-provider", title: "GlassProvider", summary: "Color scheme, tint amount and device for every piece of glass inside." },
      { slug: "glass-effect", title: "GlassEffect", summary: "A piece of glass in any shape, regular or clear, tinted, interactive." },
      { slug: "glass-effect-container", title: "GlassEffectContainer", summary: "Glass that merges when close and morphs as one piece." },
      { slug: "glass-group", title: "GlassGroup", summary: "Bake glass whose backdrop scrolls with it, and share filters between plain glass while the page scrolls." },
    ],
  },
  {
    title: "Controls",
    items: [
      { slug: "button", title: "Button", summary: "SwiftUI's Button in every system style: glass, prominent, bordered, borderless and plain, in five sizes." },
      { slug: "toggle", title: "Toggle", summary: "The iOS switch (also exported as Switch); its thumb lifts into a glass droplet under the finger." },
      { slug: "slider", title: "Slider", summary: "A value on a track; the thumb lifts into a glass droplet, with ticks, labels and a rubber band past the ends." },
      { slug: "segmented-picker", title: "SegmentedPicker", summary: "SwiftUI's segmented Picker: drag the glass droplet across the segments." },
      { slug: "stepper", title: "Stepper", summary: "Increment and decrement buttons with iOS press and repeat timing." },
      { slug: "progress-view", title: "ProgressView", summary: "A bar with a value, a spinner without." },
      { slug: "gauge", title: "Gauge", summary: "A value in a range, as a bar or a ring in the SwiftUI gauge styles." },
      { slug: "link", title: "Link", summary: "An accent-coloured anchor that opens in a new tab unless handled." },
      { slug: "text-field", title: "Text fields", summary: "TextField, SecureField and TextEditor, with the iOS caret, selection and glass edit menu." },
      { slug: "pickers", title: "Pickers", summary: "Picker styles, DatePicker and ColorPicker with their pop-ups, calendar and wheels." },
    ],
  },
  {
    title: "Presentations",
    items: [
      { slug: "alert", title: "Alert", summary: "A glass panel centered over a dim, with stacked or side-by-side actions and a text field." },
      { slug: "confirmation-dialog", title: "ConfirmationDialog", summary: "A glass bubble of actions pointing at its source." },
      { slug: "popover", title: "Popover", summary: "A glass bubble sized to its content, or a sheet on a phone." },
      { slug: "sheet", title: "Sheet", summary: "Detents, drag, the glass to opaque change, and FullScreenCover." },
      { slug: "menu", title: "Menu", summary: "Menu, ContextMenu and MenuPicker: panels that grow out of their source, with press-drag selection." },
    ],
  },
  {
    title: "Navigation",
    items: [
      { slug: "tab-view", title: "TabView", summary: "The floating glass tab bar: minimize on scroll, accessory, search, iPad top bar and sidebar." },
      { slug: "navigation-stack", title: "NavigationStack", summary: "Push, pop and swipe back under a glass bar whose toolbar items morph between pages." },
      { slug: "list", title: "List and Form", summary: "List and Form in every iOS style: sections, swipe actions, edit mode, delete, reorder, selection." },
    ],
  },
];

export const ALL_DOCS = DOCS.flatMap((group) => group.items);
export const COMPONENT_DOCS = ALL_DOCS.filter((item) => item.slug && item.slug !== "swiftui" && !item.soon);
export const docHref = (slug: string) => (slug ? `/docs/${slug}` : "/docs");

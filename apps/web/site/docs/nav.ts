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
      { slug: "glass-group", title: "GlassGroup", summary: "Glass that shares filters while the page scrolls, and glass baked with a rigid backdrop." },
    ],
  },
  {
    title: "Controls",
    items: [
      { slug: "button", title: "Button", summary: "Glass, prominent, bordered, borderless and plain buttons in five sizes." },
      { slug: "toggle", title: "Toggle", summary: "A switch whose thumb lifts into a lens under the finger." },
      { slug: "slider", title: "Slider", summary: "A continuous or stepped value with ticks, labels and a rubber band past the ends." },
      { slug: "segmented-picker", title: "SegmentedPicker", summary: "A row of mutually exclusive options with a sliding glass thumb." },
      { slug: "stepper", title: "Stepper", summary: "Increment and decrement with the system's repeat timing." },
      { slug: "progress-view", title: "ProgressView", summary: "A bar with a value, a spinner without one." },
      { slug: "gauge", title: "Gauge", summary: "A value in a range, as a bar or a ring." },
      { slug: "link", title: "Link", summary: "A real anchor that dims when pressed." },
      { slug: "text-field", title: "Text fields", summary: "TextField, SecureField and TextEditor, with the iOS caret, selection and glass edit menu." },
      { slug: "pickers", title: "Pickers", summary: "DatePicker, ColorPicker, WheelPicker and the navigation picker." },
    ],
  },
  {
    title: "Presentations",
    items: [
      { slug: "alert", title: "Alert", summary: "A centered glass panel that leans after the finger." },
      { slug: "confirmation-dialog", title: "ConfirmationDialog", summary: "A bubble of actions pointing at what opened it." },
      { slug: "popover", title: "Popover", summary: "A glass bubble sized to its content." },
      { slug: "sheet", title: "Sheet", summary: "Detents, drag, and the glass to opaque change." },
      { slug: "menu", title: "Menu", summary: "Panels that grow out of their trigger, with press-drag selection." },
    ],
  },
  {
    title: "Navigation",
    items: [
      { slug: "tab-view", title: "TabView", summary: "The floating tab bar, minimize, accessory, search, tablet top bar and sidebar." },
      { slug: "navigation-stack", title: "NavigationStack", summary: "Pages, push and swipe back, toolbar items and titles." },
      { slug: "list", title: "List and Form", summary: "Grouped rows, sections, swipe actions and edit mode." },
    ],
  },
];

export const ALL_DOCS = DOCS.flatMap((group) => group.items);
export const COMPONENT_DOCS = ALL_DOCS.filter((item) => item.slug && item.slug !== "swiftui" && !item.soon);
export const docHref = (slug: string) => (slug ? `/docs/${slug}` : "/docs");

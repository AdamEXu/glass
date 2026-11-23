import "./hooks.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h, Fragment } from "react";
import { renderToString } from "react-dom/server";

const glass = await import("@adamexu/glass");
const {
  Alert, BakeProvider, Button, Calendar, CameraCutout, CloseGlyph, ColorPicker, ConfirmGlyph, ConfirmationDialog, ContextMenu, DatePicker, EdgeEffect, Form,
  FullScreenCover, Gauge, GlassEffect, GlassEffectContainer, GlassGroup, GlassProvider, Label, LabeledContent, Link, List, ListRowAction, Menu, MenuAnchor,
  MenuButton, MenuControlGroup, MenuDivider, MenuPicker, MenuSection, MenuToggle, NavigationLink, NavigationPage, NavigationStack, NavigationStackLink,
  OutOfGlassGroup, Picker, Popover, PresentationLayer, PresentationRoot, ProgressView, Section, SecureField, SegmentedPicker, Sheet, Slider, SrgbBlend,
  SrgbFilter, StatusBar, Stepper, Submenu, SwipeActions, Switch, SystemBackChevron, Tab, TabSection, TabView, Text, TextEditor, TextField, TimeWheel, Toggle,
  ToolbarItem, ToolbarItemGroup, ToolbarSpacer, VibrantFill, VibrantText, Wheel,
} = glass;

const date = new Date(2026, 0, 15, 9, 30);
const noop = () => {};
const box = { width: 120, height: 48 };
const actions = [{ title: "OK" }, { title: "Cancel", role: "cancel" }];
const items = [{ kind: "button", title: "Copy" }];
const options = ["One", "Two"];
const both = (make) => h(Fragment, null, h(Fragment, null, make(false)), h(Fragment, null, make(true)));
const inList = (...rows) => h(List, null, h(Section, { header: "Header" }, ...rows));
const inStack = (toolbar, content) => h(NavigationStack, { idiom: "phone", root: h(NavigationPage, { title: "Title", toolbar }, content) });
const menuOf = (...children) => h(Menu, { label: "Menu" }, ...children);
const tabs = (idiom) =>
  h(
    TabView,
    { selection: "home", idiom },
    h(Tab, { value: "home", title: "Home", icon: h("svg") }, "home content"),
    h(TabSection, { title: "More" }, h(Tab, { value: "two", title: "Two", icon: h("svg") }, "two content")),
  );
const column = { id: "n", x: [0, 0], width: [80, 80], text: String, align: "center", label: "Number", valueText: String };

// The string is what the server markup must hold. Cases without one draw only in a browser (overlays) or are read
// by their parent (markers), so they assert only that nothing throws.
const cases = {
  Alert: () => both((isPresented) => h(Alert, { title: "Title", actions, isPresented })),
  BakeProvider: [() => h(BakeProvider, { value: null }, "inside"), "inside"],
  Button: [() => h(Button, { buttonStyle: "glassProminent" }, "Continue"), "Continue"],
  Calendar: [() => h(Calendar, { selection: date, onChange: noop, today: date, locale: "en-US" }), "January"],
  CameraCutout: () => h(CameraCutout, { pose: "phone", mode: "on", width: 402 }),
  CloseGlyph: [() => h(CloseGlyph), "<svg"],
  ColorPicker: [() => h(ColorPicker, { defaultSelection: "#ff0000" }, "Color"), "Color"],
  ConfirmGlyph: [() => h(ConfirmGlyph), "<svg"],
  ConfirmationDialog: () => both((isPresented) => h(ConfirmationDialog, { title: "Title", actions, isPresented })),
  ContextMenu: [() => h(ContextMenu, { items }, "target"), "target"],
  DatePicker: [() => h(DatePicker, { defaultSelection: date, now: date, locale: "en-US" }, "When"), "When"],
  EdgeEffect: () => h(EdgeEffect, { style: "soft", height: 60, background: "#fff", scheme: "light" }),
  Form: [() => h(Form, null, h(Section, null, h(Text, null, "row"))), "row"],
  FullScreenCover: () => both((isPresented) => h(FullScreenCover, { isPresented }, "cover")),
  Gauge: [() => h(Gauge, { value: 0.5 }, "Level"), "Level"],
  GlassEffect: [() => h(GlassEffect, box, "glass"), "glass"],
  GlassEffectContainer: [() => h(GlassEffectContainer, { spacing: 8 }, h(GlassEffect, { ...box, id: "a" }, "glass")), "glass"],
  GlassGroup: [() => h(GlassGroup, null, h(GlassEffect, box, "glass")), "glass"],
  GlassProvider: [() => h(GlassProvider, { scheme: "dark", tintAmount: 0.5 }, "inside"), "inside"],
  Label: [() => inList(h(Label, { title: "Wi-Fi", icon: h("svg") })), "Wi-Fi"],
  LabeledContent: [() => inList(h(LabeledContent, { title: "Name", value: "Value" })), "Value"],
  Link: [() => h(Link, { destination: "https://example.com" }, "link"), "link"],
  List: [() => inList(h(Text, null, "row")), "row"],
  ListRowAction: [() => h(ListRowAction.Provider, { value: null }, "inside"), "inside"],
  Menu: [() => menuOf(h(MenuButton, { title: "Copy" })), "Menu"],
  MenuAnchor: [() => h(MenuAnchor, { items }, (source) => h("button", source, "source")), "source"],
  MenuButton: () => menuOf(h(MenuButton, { title: "Copy" })),
  MenuControlGroup: () => menuOf(h(MenuControlGroup, { size: "small" }, h(MenuButton, { title: "Copy" }))),
  MenuDivider: () => menuOf(h(MenuButton, { title: "Copy" }), h(MenuDivider), h(MenuButton, { title: "Share" })),
  MenuPicker: [() => h(MenuPicker, { options: [{ value: "a", title: "Alpha" }], selection: "a" }), "Alpha"],
  MenuSection: () => menuOf(h(MenuSection, { title: "Section" }, h(MenuButton, { title: "Copy" }))),
  MenuToggle: () => menuOf(h(MenuToggle, { title: "Mute", isOn: true })),
  NavigationLink: [() => inStack(null, inList(h(NavigationLink, { value: 1 }, h(Text, null, "link row")))), "link row"],
  NavigationPage: [() => inStack(null, "page content"), "page content"],
  NavigationStack: [() => inStack(null, "page content"), "page content"],
  NavigationStackLink: [() => inStack(null, h(NavigationStackLink, { value: 1 }, "push")), "push"],
  OutOfGlassGroup: [() => h(GlassGroup, null, h(OutOfGlassGroup, null, "outside")), "outside"],
  Picker: [() => h(Picker, { title: "Flavor", options, pickerStyle: "segmented" }), "Two"],
  Popover: () => both((isPresented) => h(Popover, { isPresented }, "popover")),
  PresentationLayer: () =>
    h(PresentationLayer, { scheme: "light", dim: true, phase: "closed", onOutside: null, frame: { x: 0, y: 0, ...box }, root: null }, "layer"),
  PresentationRoot: [() => h(PresentationRoot, { idiom: "phone" }, "inside"), "inside"],
  ProgressView: [() => h(ProgressView, { value: 0.5 }, "Loading"), "Loading"],
  Section: [() => inList(h(Text, null, "row")), "Header"],
  SecureField: [() => h(SecureField, { title: "Password" }), "Password"],
  SegmentedPicker: [() => h(SegmentedPicker, { segments: [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }], defaultSelection: "a" }), "Beta"],
  Sheet: () => both((isPresented) => h(Sheet, { isPresented }, "sheet")),
  Slider: [() => h(Slider, { defaultValue: 0.5, "aria-label": "Volume" }), "Volume"],
  SrgbBlend: [() => h(SrgbBlend, { active: true }, "blend"), "blend"],
  SrgbFilter: [() => h("svg", null, h(SrgbFilter, { id: "f" }, h("feOffset"))), "<filter"],
  StatusBar: [() => h(StatusBar, { pose: "phone", scheme: "light", cutout: "on", time: "9:41", width: 402 }), "9:41"],
  Stepper: [() => h(Stepper, { defaultValue: 1 }, "Count"), "Count"],
  Submenu: () => menuOf(h(Submenu, { title: "Share" }, h(MenuButton, { title: "Mail" }))),
  SwipeActions: [() => inList(h(SwipeActions, { trailing: [{ title: "Delete", role: "destructive" }] }, h(Text, null, "swipe row"))), "swipe row"],
  Switch: [() => h(Switch, { defaultOn: true, "aria-label": "Wi-Fi" }), "Wi-Fi"],
  SystemBackChevron: [() => h(SystemBackChevron), "<svg"],
  Tab: [() => tabs("phone"), "home content"],
  TabSection: [() => tabs("pad"), "home content"],
  TabView: [() => tabs("duo"), "home content"],
  Text: [() => h(Text, { subtitle: "detail" }, "text"), "text"],
  TextEditor: [() => h(TextEditor, { defaultValue: "note" }), "note"],
  TextField: [() => h(TextField, { title: "Name", textFieldStyle: "roundedBorder" }), "Name"],
  TimeWheel: () => h(TimeWheel, { value: date, onChange: noop, locale: "en-US", width: 320 }),
  Toggle: [() => h(Toggle, { defaultOn: true }, "Wi-Fi"), "Wi-Fi"],
  ToolbarItem: () => inStack(h(ToolbarItem, { title: "Add" }), "page"),
  ToolbarItemGroup: () => inStack(h(ToolbarItemGroup, null, h(ToolbarItem, { title: "Add" })), "page"),
  ToolbarSpacer: () => inStack([h(ToolbarItem, { key: 1, title: "Add" }), h(ToolbarSpacer, { key: 2 }), h(ToolbarItem, { key: 3, title: "Edit" })], "page"),
  VibrantFill: () => h(VibrantFill, { scheme: "light" }),
  VibrantText: () => h(VibrantText, { scheme: "light", ink: "secondary", size: 17, weight: 400, lineHeight: 22 }, "vibrant"),
  Wheel: () => h(Wheel, { columns: [column], values: { n: 0 }, onChange: noop, width: 320 }),
};

test("every value the index exports is defined", () => {
  assert.deepEqual(Object.keys(glass).filter((name) => glass[name] == null), []);
});

test("every exported component has a server render case, and no case is for a missing export", () => {
  const components = Object.keys(glass).filter((name) => /^[A-Z][a-z]/.test(name));
  assert.deepEqual(components.sort(), Object.keys(cases).sort());
});

for (const [name, entry] of Object.entries(cases)) {
  const [make, text] = Array.isArray(entry) ? entry : [entry, null];
  for (const scheme of ["light", "dark"]) {
    test(`${name} server-renders (${scheme})`, (t) => {
      const errors = [];
      t.mock.method(console, "error", (...args) => errors.push(args.map(String).join(" ")));
      const html = renderToString(h(GlassProvider, { scheme, tintAmount: 0.5 }, make()));
      assert.deepEqual(errors, []);
      if (text) assert.ok(html.includes(text), `${name}: "${text}" is not in the markup: ${html.slice(0, 400)}`);
    });
  }
}

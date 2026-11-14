import type { Metadata } from "next";
import { DocPager } from "@/site/docs/DocPager";
import { DocHeader, MappingTable } from "@/site/docs/ui";

export const metadata: Metadata = {
  title: "SwiftUI mapping",
  description: "Every SwiftUI modifier and view this library covers, and its prop.",
  alternates: { canonical: "/docs/swiftui" },
};

const GROUPS: { title: string; rows: [string, string][] }[] = [
  {
    title: "Glass and containers",
    rows: [
      [".glassEffect(.regular, in: .capsule)", "<Glass>"],
      [".glassEffect(.clear.tint(c).interactive(), in: .circle)", '<Glass variant="clear" tint={c} interactive shape="circle">'],
      [".glassEffect(in: .rect(cornerRadius: 16))", "<Glass shape={{ radius: 16 }}>"],
      ["GlassEffectContainer(spacing: 20)", "<GlassContainer spacing={20}>"],
      [".glassEffectID(id, in: ns)", "glassId={id}"],
      [".glassEffectUnion(id:namespace:)", "union={id}"],
      [".glassEffectTransition(.materialize)", 'transition="materialize"'],
      ["Settings > Liquid Glass > Tint Amount", "<GlassProvider tintAmount>"],
    ],
  },
  {
    title: "Controls",
    rows: [
      ["Toggle(isOn:)", "<Switch checked onCheckedChange>"],
      ["Slider(value:in:step:)", "<Slider value min max step>"],
      ["Picker(...).pickerStyle(.segmented)", "<SegmentedControl items value onValueChange>"],
      [".buttonStyle(.glass) / .glassProminent", '<Button variant="glass"> / "glassProminent"'],
      [".controlSize(.large)", 'size="large"'],
      ["Stepper(title, value:, in:, step:)", "<Stepper label value min max step onValueChange>"],
      ["Stepper(title) { } onDecrement: { }", "<Stepper label onIncrement onDecrement>"],
      ["ProgressView() / ProgressView(value:, total:)", "<ProgressView /> / <ProgressView value max>"],
      [".progressViewStyle(.circular / .linear)", 'variant="circular" / "linear"'],
      ["Gauge(value:, in:) { } currentValueLabel: { }", "<Gauge value min max label currentValueLabel>"],
      [".gaugeStyle(.accessoryCircular)", 'variant="accessoryCircular"'],
      ["withAnimation { value = x } on a Gauge", "animated"],
      ["Link(title, destination:)", "<Link href>"],
      [".environment(\\.openURL, OpenURLAction { })", "onOpen"],
      [".labelsHidden()", "labelHidden"],
    ],
  },
  {
    title: "Text input",
    rows: [
      ['TextField("Name", text: $name)', '<TextField placeholder="Name" value onValueChange>'],
      ['TextField(..., prompt: Text("..."))', 'placeholder="..."'],
      ["TextField(..., axis: .vertical).lineLimit(3...6)", '<TextField axis="vertical" lineLimit={[3, 6]}>'],
      [".textFieldStyle(.roundedBorder / .plain)", 'variant="roundedBorder" / "plain"'],
      ['LabeledContent("Label") { TextField(...) }', '<TextField label="Label">'],
      [".onSubmit { }", "onSubmit"],
      [".textContentType(.emailAddress) / .keyboardType(.emailAddress)", 'autoComplete="email" / inputMode="email"'],
      [".textInputAutocapitalization(.never) / .autocorrectionDisabled()", 'autoCapitalize="none" / autoCorrect={false}'],
      [".submitLabel(.search)", 'enterKeyHint="search"'],
      [".tint(c) on a field", "tint={c}"],
      ['SecureField("Password", text:)', '<SecureField placeholder="Password" value onValueChange>'],
      ["TextEditor(text:).frame(minHeight: 120) / .frame(height: 80)", "<TextEditor minHeight={120}> / height={80}"],
      [".disabled(true) on a field", "disabled"],
    ],
  },
  {
    title: "Pickers",
    rows: [
      ["Picker(selection:).pickerStyle(.navigationLink) in a Form", "<NavigationPicker label options value onValueChange>"],
      ["Picker(selection:).pickerStyle(.wheel)", "<WheelPicker options value onValueChange>"],
      ["DatePicker(_:selection:in:displayedComponents:)", "<DatePicker value onValueChange min max components>"],
      [".datePickerStyle(.compact / .graphical / .wheel)", 'variant="compact" / "graphical" / "wheel"'],
      ["displayedComponents: [.date, .hourAndMinute]", 'components="dateAndTime" (or "date", "hourAndMinute")'],
      [".environment(\\.locale, Locale(identifier:)) on a DatePicker", "locale"],
      ["ColorPicker(_:selection:supportsOpacity:)", "<ColorPicker value onValueChange supportsOpacity>"],
    ],
  },
  {
    title: "Presentations",
    rows: [
      [".alert(title, isPresented:) { actions } message: { }", "<Alert title message actions open onOpenChange>"],
      ["Button(title, role: .destructive / .cancel) in a presentation", '{ label, role: "destructive" / "cancel", onAction }'],
      [".confirmationDialog(title, isPresented:, titleVisibility:)", "<ConfirmationDialog title titleVisibility actions trigger>"],
      [".popover(isPresented:, arrowEdge: .top)", '<Popover placement="bottom" trigger> (arrowEdge names the bubble\'s side with the tail)'],
      [".presentationCompactAdaptation(.sheet)", 'compactAdaptation="sheet"'],
      [".sheet(isPresented:) + .presentationDetents([.medium, .large], selection:)", '<Sheet detents={["medium", "large"]} selectedDetent onSelectedDetentChange>'],
      [".presentationDragIndicator(.visible)", 'dragIndicator="visible"'],
      [".presentationCornerRadius(r) / .presentationBackground(c)", "cornerRadius={r} / background={c}"],
      [".interactiveDismissDisabled()", "dismissible={false}"],
      [".presentationContentInteraction(.scrolls)", 'contentInteraction="scrolls"'],
      [".presentationSizing(.form / .page / .fitted)", 'sizing="form" / "page" / { fittedHeight }'],
      [".fullScreenCover(isPresented:)", "<FullScreenCover>"],
    ],
  },
  {
    title: "Menus",
    rows: [
      ['Menu("Options") { Button(...) }', '<Menu label="Options"><MenuItem onSelect>'],
      ["Menu { } label: { } / .menuOrder(.fixed)", '<Menu trigger={...}> / order="fixed"'],
      ["Button(role: .destructive) in a menu", '<MenuItem role="destructive">'],
      ["Toggle(isOn:) in a menu", "<MenuCheckboxItem checked onCheckedChange>"],
      ["Picker(selection:) inside a menu (inline)", "<MenuRadioGroup value onValueChange> + <MenuRadioItem>"],
      ['Divider() / Section("Title") in a menu', '<MenuSeparator /> / <MenuSection title="Title">'],
      ['Menu("More") inside a menu', '<Submenu label="More">'],
      ["ControlGroup { }.controlGroupStyle(.compactMenu / .menu)", '<MenuGroup size="small" / "medium">'],
      [".contextMenu { } preview: { }", "<ContextMenu menu={...} preview={...}>"],
      ["Picker(selection:).pickerStyle(.menu)", "<MenuPicker options value onValueChange>"],
    ],
  },
  {
    title: "Navigation and lists",
    rows: [
      ["NavigationStack(path:) { }.navigationDestination(for:)", "<NavigationStack path onPathChange destination>"],
      [".navigationTitle / .navigationSubtitle", "<NavigationPage title subtitle>"],
      [".navigationBarTitleDisplayMode(.inline)", 'titleDisplayMode="inline"'],
      [".scrollEdgeEffectStyle(.soft, for: .top) / .scrollEdgeEffectHidden()", 'scrollEdgeEffect="soft" / "hidden"'],
      [".toolbar { ToolbarItem(placement: .topBarTrailing) { Button } }", 'toolbar={<ToolbarItem placement="trailing" label icon onClick />}'],
      ["ToolbarItemGroup / ToolbarSpacer(.fixed)", '<ToolbarItemGroup> / <ToolbarSpacer variant="fixed">'],
      ["Button(role: .close) / Button(role: .confirm) in a toolbar", '<ToolbarItem role="close"> / role="confirm"'],
      [".sharedBackgroundVisibility(.hidden)", "sharedBackground={false}"],
      [".navigationBarBackButtonHidden()", "hideBackButton"],
      [".searchable(text:) (its place in the bar)", "searchable"],
      ["NavigationLink(value:)", "<NavigationLink value>"],
      ["@Environment(\\.dismiss) / path access", "useNavigation()"],
      ["List { Section(header:footer:) { } }.listStyle(.plain)", '<List variant="plain"><Section header footer>'],
      ["Form { }", "<Form>"],
      ["ForEach.onDelete / .onMove", "<Section onDelete onMove>"],
      ["\\.editMode / List(selection:)", "editing / selection onSelectionChange"],
      [".swipeActions(edge: .leading) { }", "<SwipeActions leading={[...]}>"],
      ['Label("Wi-Fi", systemImage:) / LabeledContent("Name", value:)', "<Label icon> / <LabeledContent label value>"],
      ['Toggle("Wi-Fi", isOn:)', "<Switch>Wi-Fi</Switch>"],
      ["Slider(...) minimumValueLabel: maximumValueLabel:", "<Slider minLabel maxLabel>"],
      ['Button("Delete", role: .destructive) in a List', "<Button destructive> (no variant: the row's press)"],
    ],
  },
  {
    title: "Tab view",
    rows: [
      ["TabView(selection:)", "<TabView value onValueChange>"],
      ['Tab("Home", systemImage: "house", value: 0)', '<Tab value={0} label="Home" icon={<House />}>'],
      ["Tab(role: .search)", '<Tab role="search">'],
      [".badge(3)", "badge={3}"],
      ['TabSection("Albums")', '<TabSection label="Albums">'],
      [".tabViewStyle(.sidebarAdaptable)", 'variant="sidebarAdaptable"'],
      [".tabBarMinimizeBehavior(.onScrollDown)", 'minimizeBehavior="onScrollDown"'],
      [".tabViewBottomAccessory { }", "accessory={...}"],
      [".tabViewCustomization($c)", "customizable"],
      [".tabPlacement(.sidebarOnly)", 'placement="sidebarOnly"'],
      [".defaultVisibility(.hidden, for: .tabBar)", 'defaultVisibility="hidden"'],
      [".defaultTabBarPlacement(.sidebar)", 'placement="sidebar" (TabView, duo)'],
    ],
  },
];

export default function SwiftUIPage() {
  return (
    <>
      <article className="doc">
        <DocHeader
          title="SwiftUI mapping"
          summary="Every SwiftUI view and modifier this library covers, and the component or prop that stands for it. Sizes are CSS px, which the library treats as points."
        />
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h2>{group.title}</h2>
            <MappingTable rows={group.rows} />
          </section>
        ))}
      </article>
      <DocPager slug="swiftui" />
    </>
  );
}

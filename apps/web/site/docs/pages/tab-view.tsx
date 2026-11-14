"use client";

import { Tab, TabSection, TabView } from "@adamexu/glass";
import { FolderOpen, House, Inbox, Music, Play, Search, Settings, Star, Users } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { DemoPage, Phone } from "./Phone";

const icon = (Icon: typeof House) => <Icon size={24} strokeWidth={2} />;

function NowPlaying() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px", width: "100%" }}>
      <Music size={20} strokeWidth={2} style={{ flex: "none" }} />
      <span style={{ fontWeight: 600, fontSize: 15, whiteSpace: "nowrap" }}>Now Playing</span>
      <span style={{ flex: 1 }} />
      <Play size={20} strokeWidth={2} style={{ flex: "none" }} />
    </div>
  );
}

const PHONE_PAGES = {
  home: <DemoPage title="Home" />,
  inbox: <DemoPage title="Inbox" offset={3} />,
  shared: <DemoPage title="Shared" offset={6} />,
  files: <DemoPage title="Files" offset={2} />,
  search: <DemoPage title="Search" offset={8} />,
};

const PAD_PAGES = {
  home: <DemoPage title="Home" />,
  starred: <DemoPage title="Starred" offset={5} />,
  files: <DemoPage title="Files" offset={2} />,
  shared: <DemoPage title="Shared" offset={7} />,
  settings: <DemoPage title="Settings" offset={4} />,
  search: <DemoPage title="Search" offset={9} />,
};

const ACCESSORY = <NowPlaying />;

function PhoneExample() {
  const [selection, setSelection] = useState("home");
  return (
    <Example
      backdrop="plain"
      code={`const [selection, setSelection] = useState("home");

<div style={{ position: "relative", width: 402, height: 640, overflow: "hidden" }}>
  <TabView
    selection={selection}
    onSelectionChange={setSelection}
    idiom="phone"
    minimizeBehavior="onScrollDown"
    bottomAccessory={<NowPlaying />}
  >
    <Tab value="home" title="Home" icon={<House size={24} />}><Page title="Home" /></Tab>
    <Tab value="inbox" title="Inbox" icon={<Inbox size={24} />} badge={3}><Page title="Inbox" /></Tab>
    <Tab value="shared" title="Shared" icon={<Users size={24} />}><Page title="Shared" /></Tab>
    <Tab value="files" title="Files" icon={<FolderOpen size={24} />}><Page title="Files" /></Tab>
    <Tab value="search" role="search" title="Search" icon={<Search size={24} />}><Page title="Search" /></Tab>
  </TabView>
</div>`}
    >
      <Phone title="Home">
        <TabView selection={selection} onSelectionChange={setSelection} idiom="phone" minimizeBehavior="onScrollDown" bottomAccessory={ACCESSORY}>
          <Tab value="home" title="Home" icon={icon(House)}>
            {PHONE_PAGES.home}
          </Tab>
          <Tab value="inbox" title="Inbox" icon={icon(Inbox)} badge={3}>
            {PHONE_PAGES.inbox}
          </Tab>
          <Tab value="shared" title="Shared" icon={icon(Users)}>
            {PHONE_PAGES.shared}
          </Tab>
          <Tab value="files" title="Files" icon={icon(FolderOpen)}>
            {PHONE_PAGES.files}
          </Tab>
          <Tab value="search" role="search" title="Search" icon={icon(Search)}>
            {PHONE_PAGES.search}
          </Tab>
        </TabView>
      </Phone>
    </Example>
  );
}

function PadExample() {
  const [selection, setSelection] = useState("home");
  return (
    <Example
      backdrop="plain"
      code={`<TabView selection={selection} onSelectionChange={setSelection} idiom="pad" tabViewStyle="sidebarAdaptable">
  <Tab value="home" title="Home" icon={<House size={24} />}><Page title="Home" /></Tab>
  <Tab value="starred" title="Starred" icon={<Star size={24} />}><Page title="Starred" /></Tab>
  <TabSection title="Folders">
    <Tab value="files" title="Files" icon={<FolderOpen size={24} />}><Page title="Files" /></Tab>
    <Tab value="shared" title="Shared" icon={<Users size={24} />}><Page title="Shared" /></Tab>
  </TabSection>
  <Tab value="settings" title="Settings" icon={<Settings size={24} />}><Page title="Settings" /></Tab>
  <Tab value="search" role="search" title="Search" icon={<Search size={24} />}><Page title="Search" /></Tab>
</TabView>`}
    >
      <Phone title="Home" wide idiom="pad">
        <TabView selection={selection} onSelectionChange={setSelection} idiom="pad" tabViewStyle="sidebarAdaptable">
          <Tab value="home" title="Home" icon={icon(House)}>
            {PAD_PAGES.home}
          </Tab>
          <Tab value="starred" title="Starred" icon={icon(Star)}>
            {PAD_PAGES.starred}
          </Tab>
          <TabSection title="Folders">
            <Tab value="files" title="Files" icon={icon(FolderOpen)}>
              {PAD_PAGES.files}
            </Tab>
            <Tab value="shared" title="Shared" icon={icon(Users)}>
              {PAD_PAGES.shared}
            </Tab>
          </TabSection>
          <Tab value="settings" title="Settings" icon={icon(Settings)}>
            {PAD_PAGES.settings}
          </Tab>
          <Tab value="search" role="search" title="Search" icon={icon(Search)}>
            {PAD_PAGES.search}
          </Tab>
        </TabView>
      </Phone>
    </Example>
  );
}

export default function TabViewDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="TabView"
        summary="The floating glass tab bar. Press and drag across it and a lens follows the finger. On a phone it can minimize while content scrolls and carry an accessory; on a tablet it becomes a top bar, with a sidebar when there is room."
        importLine={`import { Tab, TabSection, TabView } from "@adamexu/glass";`}
      />

      <h2>Phone</h2>
      <p>
        The TabView fills its box, and the selected tab&apos;s content fills it under the bar. Scroll a page down and the bar shrinks into the selected tab&apos;s
        circle, with the accessory beside it and the search tab in a circle of its own; scroll back to the top and it grows again.
      </p>
      <PhoneExample />
      <p>
        A page that scrolls should be its own scroller filling the tab (for example <code>position: absolute; inset: 0; overflow-y: auto</code>) with an opaque
        background. Keep each tab&apos;s content element stable (a constant or a memo) so hidden tabs don&apos;t re-render when the selection changes. More than five
        tabs put the fifth and later under More, a list with its own back button. A box wider than tall lays the items inline.
      </p>

      <h2>Tablet</h2>
      <p>
        With the pad idiom the bar floats at the top from 668 px wide. With <code>tabViewStyle=&quot;sidebarAdaptable&quot;</code>, a landscape box over 1024 px
        wide shows a sidebar too, toggled from the bar; this box is narrower, so it shows the top bar alone. Content under the pad bars is inset by{" "}
        <code>--tab-view-inset-top|left|bottom|right</code>, set on the content.
      </p>
      <PadExample />

      <h2>Props</h2>
      <PropsTable
        title="TabView"
        rows={[
          { name: "selection", type: "V extends string | number", description: "Required. The selected tab's value; the TabView is always controlled." },
          { name: "onSelectionChange", type: "(value: V) => void", description: "A tap, a drag's lift-off, a sidebar or More row." },
          {
            name: "tabViewStyle",
            type: '"automatic" | "sidebarAdaptable" | "tabBarOnly"',
            default: '"automatic"',
            description: "sidebarAdaptable: wide pad windows show a sidebar, and the top bar a sidebar toggle.",
          },
          {
            name: "minimizeBehavior",
            type: '"automatic" | "onScrollDown" | "onScrollUp" | "never"',
            default: '"automatic"',
            description: "Phone: the bar shrinks into the selected tab's circle while the content scrolls (automatic does not minimize).",
          },
          { name: "bottomAccessory", type: "ReactNode", description: "Phone: glass above the bar (a now-playing row), beside the minimized bar." },
          {
            name: "idiom",
            type: '"auto" | "phone" | "pad" | "duo"',
            default: '"auto"',
            description: "auto lays out as an iPad window of the box's size (a bottom bar under 668 px). Pass phone for an iPhone; duo for the foldable's layouts.",
          },
          {
            name: "defaultTabBarPlacement",
            type: '"automatic" | "sidebar" | "tabBar"',
            default: '"automatic"',
            description: 'Duo with tabViewStyle="sidebarAdaptable": "sidebar" floats a sidebar on the inner screen.',
          },
          { name: "customization", type: "boolean", default: "false", description: "Pad: the sidebar's Edit, and holding a top-bar item to customize the bar." },
          { name: "sidebarFocus", type: "boolean", default: "true", description: "Pad: the selected sidebar row as with keyboard focus (blue) or without (gray)." },
          {
            name: "safeAreaInsets",
            type: "Partial<{ top; left; bottom; right }>",
            default: "an iPad's full screen",
            description: "Pad: the window's safe-area insets in px (full screen 32 top and 20 bottom; a window that does not fill the screen 10 and 10).",
          },
          { name: "debugCellWidths, debugEditing", type: "number[], boolean", description: "For comparisons with iOS only: UIKit's top-bar cell widths; start the sidebar in Edit mode." },
          { name: "className, style", type: "string, CSSProperties", description: "On the TabView's box. It fills its parent (100% by 100%)." },
          { name: "children", type: "ReactNode", description: "Tab and TabSection elements." },
        ]}
      />
      <PropsTable
        title="Tab"
        rows={[
          { name: "value", type: "V", description: "Required. The tab's value." },
          { name: "title", type: "string", description: "Required. Its title." },
          { name: "icon", type: "ReactNode", description: "Required. 24 px, currentColor (Lucide icons fit)." },
          { name: "badge", type: "number | string", description: 'A count or short text; 0 and "" hide it.' },
          { name: "role", type: '"search"', description: "The search tab: its own circle beside the minimized bar on phones, the bar's trailing button on pads." },
          { name: "customizationId", type: "string", description: "Identifies it for customization." },
          {
            name: "customizationBehavior",
            type: '"automatic" | "reorderable" | "disabled"',
            description: "disabled: a bare sidebar row and a dimmed bar item. reorderable: no checkmark, it cannot be hidden.",
          },
          {
            name: "tabPlacement",
            type: '"automatic" | "pinned" | "sidebarOnly" | "optional"',
            description: "sidebarOnly never goes to the bar; optional starts off the bar and keeps its capsule in a sidebar-only section.",
          },
          { name: "defaultVisibility", type: '"automatic" | "hidden"', description: "hidden: starts off the bar, in the sidebar, and can be dragged onto it." },
          { name: "sidebarItem", type: "TabSidebarItem", description: "Pad sidebar row options, below." },
          { name: "children", type: "ReactNode", description: "The tab's content." },
        ]}
      />
      <PropsTable
        title="TabSidebarItem"
        rows={[
          { name: "onDelete", type: "() => void", description: "Shows a delete control in Edit mode; called once the row has gone." },
          { name: "thumbnail", type: "string", description: "An image URL drawn as is, in place of icon." },
          { name: "wraps", type: "boolean", description: "Long titles wrap to two lines and the row grows." },
          { name: "locked", type: "boolean", description: "Draws a lock." },
          { name: "fixedInSection", type: "boolean", description: "No reorder control." },
        ]}
      />
      <PropsTable
        title="TabSection"
        rows={[
          { name: "title", type: "string", description: "Required. The section's title." },
          { name: "customizationId", type: "string", description: "Identifies it for customization." },
          { name: "tabPlacement", type: '"automatic" | "sidebarOnly"', description: "sidebarOnly: the section is not one item in the bar; its tabs can go there alone." },
          { name: "children", type: "ReactNode", description: "Tab elements." },
        ]}
      />

      <h2>Behaviour</h2>
      <ul>
        <li>Phone: the floating bottom bar, items stacked (inline when the box is wider than tall); more than five tabs go under More.</li>
        <li>Pad: a floating top bar from 668 px wide, and a sidebar with sidebarAdaptable in a landscape box over 1024 px wide; a narrower box keeps a bottom bar with the pad&apos;s spacing.</li>
        <li>Duo: a vertical strip at the trailing edge, or a floating sidebar.</li>
      </ul>
      <p>
        A tab once shown keeps its state and scroll; one not shown yet is built while the page is idle, so its first show is as quick as the rest. Hidden tabs are{" "}
        <code>inert</code> under <code>content-visibility: hidden</code>. Bar items are buttons named by their titles.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["TabView(selection:)", "<TabView selection onSelectionChange>"],
          ['Tab("Home", systemImage: "house", value: 0)', '<Tab value={0} title="Home" icon={<House />}>'],
          ["Tab(role: .search)", '<Tab role="search">'],
          [".badge(3)", "badge={3}"],
          ['TabSection("Albums")', '<TabSection title="Albums">'],
          [".tabViewStyle(.sidebarAdaptable)", 'tabViewStyle="sidebarAdaptable"'],
          [".tabBarMinimizeBehavior(.onScrollDown)", 'minimizeBehavior="onScrollDown"'],
          [".tabViewBottomAccessory { }", "bottomAccessory={...}"],
          [".tabViewCustomization($c)", "customization"],
          [".customizationID(_:) / .customizationBehavior(_:for:)", "customizationId / customizationBehavior"],
          [".tabPlacement(.sidebarOnly)", 'tabPlacement="sidebarOnly"'],
          [".defaultVisibility(.hidden, for: .tabBar)", 'defaultVisibility="hidden"'],
          [".defaultTabBarPlacement(.sidebar)", 'defaultTabBarPlacement="sidebar"'],
        ]}
      />
    </article>
  );
}

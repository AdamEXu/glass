"use client";

import { Tab, TabSection, TabView } from "@adamexu/glass";
import { CloudUpload, FolderOpen, House, Inbox, Search, Settings, Star, Users } from "lucide-react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { DemoPage, Phone } from "./Phone";

const icon = (Icon: typeof House) => <Icon size={24} strokeWidth={2} />;

function Accessory() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, height: "100%", padding: "0 18px", fontSize: 15, fontWeight: 600 }}>
      <CloudUpload size={20} strokeWidth={2} />
      Uploading 3 items
    </div>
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
        circle, with the accessory beside it and the search tab in a circle of its own.
      </p>
      <Example
        backdrop="plain"
        code={`<div style={{ position: "relative", width: 390, height: 640, overflow: "hidden" }}>
  <TabView
    aria-label="Sections"
    minimizeBehavior="onScrollDown"
    accessory={<Accessory />}
    safeAreaInsets={{ bottom: 16 }}
  >
    <Tab value="home" label="Home" icon={<House />}><Page title="Home" /></Tab>
    <Tab value="inbox" label="Inbox" icon={<Inbox />} badge={3}><Page title="Inbox" /></Tab>
    <Tab value="shared" label="Shared" icon={<Users />}><Page title="Shared" /></Tab>
    <Tab value="files" label="Files" icon={<FolderOpen />}><Page title="Files" /></Tab>
    <Tab value="search" role="search" label="Search" icon={<Search />}><Page title="Search" /></Tab>
  </TabView>
</div>`}
      >
        <Phone title="Home">
          <TabView aria-label="Sections" minimizeBehavior="onScrollDown" accessory={<Accessory />} safeAreaInsets={{ bottom: 16 }}>
            <Tab value="home" label="Home" icon={icon(House)}>
              <DemoPage title="Home" />
            </Tab>
            <Tab value="inbox" label="Inbox" icon={icon(Inbox)} badge={3}>
              <DemoPage title="Inbox" offset={3} />
            </Tab>
            <Tab value="shared" label="Shared" icon={icon(Users)}>
              <DemoPage title="Shared" offset={6} />
            </Tab>
            <Tab value="files" label="Files" icon={icon(FolderOpen)}>
              <DemoPage title="Files" offset={2} />
            </Tab>
            <Tab value="search" role="search" label="Search" icon={icon(Search)}>
              <DemoPage title="Search" offset={8} />
            </Tab>
          </TabView>
        </Phone>
      </Example>
      <p>
        A page that scrolls should be its own scroller filling the tab (for example <code>position: absolute; inset: 0; overflow-y: auto</code>) with an opaque
        background. More than five tabs put the fifth and later under More, a list with its own back button. A box wider than tall lays the items inline.
      </p>

      <h2>Tablet</h2>
      <p>
        With the pad idiom the bar floats at the top from 668 px wide. With <code>variant=&quot;sidebarAdaptable&quot;</code>, a landscape box over 1024 px wide
        shows a sidebar too, toggled from the bar; this box is narrower, so it shows the top bar alone. Content under the pad bars is inset by{" "}
        <code>--tab-view-inset-top|left|bottom|right</code>, set on the content.
      </p>
      <Example
        backdrop="plain"
        code={`<TabView idiom="pad" variant="sidebarAdaptable" aria-label="Library">
  <Tab value="home" label="Home" icon={<House />}><Page title="Home" /></Tab>
  <Tab value="starred" label="Starred" icon={<Star />}><Page title="Starred" /></Tab>
  <TabSection label="Folders">
    <Tab value="files" label="Files" icon={<FolderOpen />}><Page title="Files" /></Tab>
    <Tab value="shared" label="Shared" icon={<Users />}><Page title="Shared" /></Tab>
  </TabSection>
  <Tab value="settings" label="Settings" icon={<Settings />}><Page title="Settings" /></Tab>
  <Tab value="search" role="search" label="Search" icon={<Search />}><Page title="Search" /></Tab>
</TabView>`}
      >
        <Phone title="Home" wide idiom="pad">
          <TabView idiom="pad" variant="sidebarAdaptable" aria-label="Library">
            <Tab value="home" label="Home" icon={icon(House)}>
              <DemoPage title="Home" />
            </Tab>
            <Tab value="starred" label="Starred" icon={icon(Star)}>
              <DemoPage title="Starred" offset={5} />
            </Tab>
            <TabSection label="Folders">
              <Tab value="files" label="Files" icon={icon(FolderOpen)}>
                <DemoPage title="Files" offset={2} />
              </Tab>
              <Tab value="shared" label="Shared" icon={icon(Users)}>
                <DemoPage title="Shared" offset={7} />
              </Tab>
            </TabSection>
            <Tab value="settings" label="Settings" icon={icon(Settings)}>
              <DemoPage title="Settings" offset={4} />
            </Tab>
            <Tab value="search" role="search" label="Search" icon={icon(Search)}>
              <DemoPage title="Search" offset={9} />
            </Tab>
          </TabView>
        </Phone>
      </Example>

      <h2>Props</h2>
      <PropsTable
        title="TabView"
        rows={[
          { name: "value", type: "T extends string | number", description: "Controlled selection." },
          { name: "defaultValue", type: "T", default: "the first tab", description: "Initial selection when uncontrolled." },
          { name: "onValueChange", type: "(value: T) => void", description: "A tap, a drag's lift-off, the keyboard, a More row." },
          {
            name: "variant",
            type: '"automatic" | "sidebarAdaptable" | "tabBarOnly"',
            default: '"automatic"',
            description: "sidebarAdaptable: wide pad windows show a sidebar, and the top bar a sidebar toggle.",
          },
          {
            name: "minimizeBehavior",
            type: '"automatic" | "onScrollDown" | "onScrollUp" | "never"',
            default: '"automatic"',
            description: "Phone: the bar shrinks into the selected tab's circle while the content scrolls.",
          },
          { name: "accessory", type: "ReactNode", description: "Phone: glass above the bar (a now-playing row), beside the minimized bar." },
          { name: "idiom", type: '"auto" | "phone" | "pad" | "duo"', default: '"auto"', description: "auto: the provider's idiom. duo: the foldable layouts." },
          { name: "placement", type: '"automatic" | "sidebar" | "tabBar"', default: '"automatic"', description: 'Duo with variant="sidebarAdaptable": "sidebar" floats a sidebar.' },
          { name: "customizable", type: "boolean", default: "false", description: "Pad: the sidebar's Edit, and holding a top-bar item to customize the bar." },
          { name: "sidebarFocused", type: "boolean", default: "true", description: "Pad: the selected sidebar row as with keyboard focus (blue) or without (gray)." },
          { name: "safeAreaInsets", type: "Partial<{ top; left; bottom; right }>", description: "Overrides env(safe-area-inset-*) per side." },
          {
            name: "icons",
            type: "Partial<TabViewIcons>",
            description: "The pad bars' glyphs (sidebar, hideSidebar, chevronLeft/Right/Down, done, lock) as 24-unit SVG content.",
          },
          { name: "aria-label", type: "string", description: "Names the tablist." },
          { name: "className, style", type: "string, CSSProperties", description: "On the TabView's box." },
          { name: "children", type: "ReactNode", description: "Tab and TabSection elements." },
        ]}
      />
      <PropsTable
        title="Tab"
        rows={[
          { name: "value", type: "T", description: "Required. The tab's value." },
          { name: "label", type: "string", description: "Required. Its title." },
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
            name: "placement",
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
          { name: "wraps", type: "boolean", description: "Long labels wrap to two lines and the row grows." },
          { name: "locked", type: "boolean", description: "Draws a lock." },
          { name: "fixedInSection", type: "boolean", description: "No reorder control." },
        ]}
      />
      <PropsTable
        title="TabSection"
        rows={[
          { name: "label", type: "string", description: "Required. The section's title." },
          { name: "customizationId", type: "string", description: "Identifies it for customization." },
          { name: "placement", type: '"automatic" | "sidebarOnly"', description: "sidebarOnly: the section is not one item in the bar; its tabs can go there alone." },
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
        A tab once shown keeps its state and scroll. The bars are one <code>role=&quot;tablist&quot;</code> with arrow keys, Home and End; each panel is a{" "}
        <code>role=&quot;tabpanel&quot;</code> labelled by its tab. Under reduced motion a new selection and the minimized bar settle at once. Where glass does not
        render, the bars draw a flat selection and no lens.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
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
        ]}
      />
    </article>
  );
}

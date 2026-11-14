"use client";

import {
  Button,
  Label,
  LabeledContent,
  List,
  type MenuNode,
  NavigationLink,
  NavigationPage,
  type NavigationPageProps,
  NavigationStack,
  Section,
  ToolbarItem,
  ToolbarItemGroup,
  ToolbarSpacer,
} from "@adamexu/glass";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Bell, Folder, Palette, Plus, Share, Shield, SlidersHorizontal, Star } from "lucide-react";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";
import { Phone } from "./Phone";

type Route = "display" | "alerts" | "privacy";

const TITLES: Record<Route, string> = { display: "Display", alerts: "Alerts", privacy: "Privacy" };

const ADD_MENU: MenuNode[] = [
  { kind: "button", title: "New folder", icon: <Folder size={20} /> },
  { kind: "button", title: "New favorite", icon: <Star size={20} /> },
];

function StackExample() {
  const [path, setPath] = useState<Route[]>([]);

  const root = useMemo(
    () => (
      <NavigationPage title="Settings" toolbar={<ToolbarItem title="Add" icon={Plus} menu={ADD_MENU} />}>
        <List>
          <Section>
            <NavigationLink key="display" value="display">
              <Label title="Display" icon={<Palette size={20} />} />
            </NavigationLink>
            <NavigationLink key="alerts" value="alerts">
              <Label title="Alerts" icon={<Bell size={20} />} />
            </NavigationLink>
            <NavigationLink key="privacy" value="privacy">
              <Label title="Privacy" icon={<Shield size={20} />} />
            </NavigationLink>
          </Section>
          <Section header="About">
            {Array.from({ length: 10 }, (_, i) => (
              <LabeledContent key={i} title={`Setting ${i + 1}`} value={i % 2 ? "On" : "Off"} />
            ))}
          </Section>
        </List>
      </NavigationPage>
    ),
    [],
  );

  const destination = useCallback(
    (route: Route): ReactElement<NavigationPageProps> => (
      <NavigationPage
        title={TITLES[route]}
        titleDisplayMode="inline"
        toolbar={
          <>
            <ToolbarItemGroup placement="topBarTrailing">
              <ToolbarItem title="Favorite" icon={Star} />
              <ToolbarItem title="Share" icon={Share} />
            </ToolbarItemGroup>
            <ToolbarItem placement="bottomBar" title="Filter" icon={SlidersHorizontal} />
            <ToolbarSpacer placement="bottomBar" />
            <ToolbarItem placement="bottomBar" title="Done" prominent onAction={() => setPath([])} />
          </>
        }
      >
        <List>
          <Section header="Details">
            <LabeledContent key="status" title="Status" value="On" />
            <LabeledContent key="updated" title="Updated" value="Today" />
          </Section>
          <Section>
            <Button key="reset" role="destructive" onClick={() => setPath([])}>
              Back to Settings
            </Button>
          </Section>
        </List>
      </NavigationPage>
    ),
    [],
  );

  return (
    <Example
      backdrop="plain"
      code={`const [path, setPath] = useState<Route[]>([]);

const root = (
  <NavigationPage
    title="Settings"
    toolbar={
      <ToolbarItem title="Add" icon={Plus} menu={[
        { kind: "button", title: "New folder", icon: <Folder size={20} /> },
        { kind: "button", title: "New favorite", icon: <Star size={20} /> },
      ]} />
    }
  >
    <List>
      <Section>
        <NavigationLink key="display" value="display"><Label title="Display" icon={<Palette size={20} />} /></NavigationLink>
        <NavigationLink key="alerts" value="alerts"><Label title="Alerts" icon={<Bell size={20} />} /></NavigationLink>
        <NavigationLink key="privacy" value="privacy"><Label title="Privacy" icon={<Shield size={20} />} /></NavigationLink>
      </Section>
      <Section header="About">
        {Array.from({ length: 10 }, (_, i) => (
          <LabeledContent key={i} title={\`Setting \${i + 1}\`} value={i % 2 ? "On" : "Off"} />
        ))}
      </Section>
    </List>
  </NavigationPage>
);

const destination = (route: Route) => (
  <NavigationPage
    title={TITLES[route]}
    titleDisplayMode="inline"
    toolbar={
      <>
        <ToolbarItemGroup placement="topBarTrailing">
          <ToolbarItem title="Favorite" icon={Star} />
          <ToolbarItem title="Share" icon={Share} />
        </ToolbarItemGroup>
        <ToolbarItem placement="bottomBar" title="Filter" icon={SlidersHorizontal} />
        <ToolbarSpacer placement="bottomBar" />
        <ToolbarItem placement="bottomBar" title="Done" prominent onAction={() => setPath([])} />
      </>
    }
  >
    <List>
      <Section header="Details">
        <LabeledContent key="status" title="Status" value="On" />
        <LabeledContent key="updated" title="Updated" value="Today" />
      </Section>
      <Section>
        <Button key="reset" role="destructive" onClick={() => setPath([])}>Back to Settings</Button>
      </Section>
    </List>
  </NavigationPage>
);

<NavigationStack root={root} destination={destination} path={path} onPathChange={(next) => setPath(next as Route[])} />`}
    >
      <Phone title="Settings">
        <NavigationStack root={root} destination={destination} path={path} onPathChange={(next) => setPath(next as Route[])} />
      </Phone>
    </Example>
  );
}

export default function NavigationStackDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="NavigationStack"
        summary="Pages that push over a dimmed, parallaxed parent and swipe back. The bar is glass: toolbar items run into capsules that morph between pages, and a large title hands over to the inline one as it scrolls under the bar."
        importLine={`import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";`}
      />

      <h2>Push, swipe back, toolbars</h2>
      <p>
        Tap a row to push its page. Drag right from anywhere on a pushed page (not the bar&apos;s buttons) to go back; let go past half or with a flick to finish.
        Scroll the root page to see the large title hand over to the bar, and press Add for its menu.
      </p>
      <StackExample />
      <Note>
        <code>root</code> and what <code>destination</code> returns must be <code>NavigationPage</code> elements themselves: the stack reads their props. A
        component of your own that renders a NavigationPage is read as an empty page, so build pages with a plain function, as <code>destination</code> above. Keep{" "}
        <code>root</code> and <code>destination</code> stable (useMemo, useCallback) so the bars are not laid out again on every render.
      </Note>

      <h2>The bar</h2>
      <p>
        Items run into capsules, leading from the left and trailing from the right. A title centres when it clears them and leads otherwise; items that do not fit
        go under a More menu. A push slides the new page in and the bar&apos;s capsules morph to its items; give an item the same <code>id</code> (or title) on both
        pages and it moves with the morph instead of crossfading. The scroll edge effect under the bar is a blur at the top of the page and turns hard once
        content is under the bar. The stack is an iPhone&apos;s by default; pass <code>idiom</code> and <code>metrics</code> (<code>padMetrics</code>,{" "}
        <code>duoMetrics</code>) for the other devices.
      </p>

      <h2>Props</h2>
      <PropsTable
        title="NavigationStack"
        rows={[
          { name: "root", type: "ReactElement<NavigationPageProps>", description: "Required. The root page." },
          { name: "destination", type: "(value: never) => ReactElement<NavigationPageProps>", description: "The page for a value on the path." },
          { name: "path", type: "unknown[]", description: "The path past the root; controlled when given, else the stack keeps its own." },
          { name: "onPathChange", type: "(path: unknown[]) => void", description: "Push, pop, back button, swipe back." },
          { name: "idiom", type: '"phone" | "pad" | "duo"', default: '"phone"', description: "The device whose bar layout to use." },
          { name: "metrics", type: "Metrics", default: "PHONE", description: "Bar metrics of this window: PHONE, padMetrics(fullScreen), duoMetrics(screen)." },
          { name: "tabBar", type: '"top" | "bottom"', description: "Under a TabView's bar: at the top (iPad) a root title goes and content scrolls under with no edge effect." },
          { name: "backIcon", type: "ComponentType", default: "Lucide ChevronLeft", description: "The back button's glyph; SystemBackChevron is what a stock app has." },
          { name: "inlineTitleOffset", type: "number", default: "0", description: "Moves the inline title down by this many px." },
          { name: "className, style", type: "string, CSSProperties", description: "On the stack's box. It fills its parent." },
        ]}
      />
      <PropsTable
        title="NavigationPage"
        rows={[
          { name: "title", type: "string", description: "The page's title." },
          { name: "subtitle", type: "string", description: "A line under the title." },
          {
            name: "titleDisplayMode",
            type: '"automatic" | "inline" | "large"',
            default: '"automatic"',
            description: "automatic: the page beneath's (the root's is large).",
          },
          {
            name: "scrollEdgeEffectStyle",
            type: '"automatic" | "soft" | "hard"',
            default: '"automatic"',
            description: "automatic: a blur at the top, hard once content is under the bar.",
          },
          { name: "scrollEdgeEffectHidden", type: "boolean", description: "No edge effect." },
          { name: "toolbar", type: "ReactNode", description: "ToolbarItem, ToolbarItemGroup, ToolbarSpacer." },
          { name: "searchable", type: "boolean", description: "Places and draws a search field's capsule (phone: bottom bar; pad: last in the top bar)." },
          { name: "backButtonHidden", type: "boolean", description: "No back button on this page." },
          { name: "background", type: "string", default: "system background", description: "A colour behind the content (a List sets its own)." },
          { name: "backdrop", type: "ReactNode", description: "Fixed behind the scrolling content." },
          { name: "children", type: "ReactNode", description: "Scrolls under the bar; a List here uses the page's scroll view." },
        ]}
      />
      <PropsTable
        title="ToolbarItem"
        rows={[
          {
            name: "placement",
            type: '"topBarLeading" | "topBarTrailing" | "principal" | "bottomBar" | "status"',
            default: '"topBarTrailing"',
            description: "Where in the bars it goes.",
          },
          { name: "title", type: "string", description: "The title, or the accessible name of an icon item." },
          { name: "icon", type: "ComponentType", description: "A Lucide icon component (Plus, not <Plus />), drawn at 24 px." },
          { name: "onAction", type: "() => void", description: "Runs on press." },
          { name: "disabled", type: "boolean", description: "Dimmed; doesn't respond." },
          { name: "tint", type: "string", description: "The item's colour." },
          { name: "prominent", type: "boolean", description: "A tinted capsule of its own (.borderedProminent)." },
          { name: "sharedBackground", type: "boolean", default: "true", description: "false: no glass, out of its neighbours' capsule." },
          { name: "id", type: "string", default: "its title", description: "Keeps an item across pages so it moves with the morph." },
          { name: "menu", type: "MenuNode[]", description: "A press opens this menu from the capsule (see Menu)." },
        ]}
      />
      <PropsTable
        title="ToolbarItemGroup, ToolbarSpacer"
        rows={[
          { name: "placement", type: "Placement", description: "Both: where the group or spacer goes." },
          { name: "children", type: "ReactNode", description: "ToolbarItemGroup: its items, placed together." },
          { name: "sizing", type: '"flexible" | "fixed"', default: '"flexible"', description: "ToolbarSpacer: a gap that grows to fill, or a fixed one." },
        ]}
      />
      <PropsTable
        title="NavigationStackLink"
        rows={[
          { name: "value", type: "unknown", description: "Required. Pushed on the stack when pressed." },
          { name: "children", type: "ReactNode", description: "The label, laid out as a 72 px row." },
          { name: "className, style", type: "string, CSSProperties", description: "On the link's button." },
        ]}
      />
      <p>
        In a <code>List</code>, push with the List&apos;s own <code>NavigationLink</code> row (a chevron, the press, and the highlight that stays under the new page).
        Outside one, <code>NavigationStackLink</code> is a plain button that pushes its value.
      </p>
      <PropsTable
        title="useNavigation()"
        rows={[
          { name: "path", type: "unknown[]", description: "The current path past the root." },
          { name: "push", type: "(value: unknown) => void", description: "Pushes a value." },
          { name: "pop", type: "() => void", description: "Goes back one page." },
        ]}
      />
      <p>
        <code>useNavigation()</code> returns <code>null</code> outside a NavigationStack.
      </p>

      <h2>Behaviour</h2>
      <p>
        Pages stay mounted down the stack, so each keeps its scroll; the top two draw. The bars wait for the stack&apos;s real size, so they don&apos;t morph
        across on first show, and lay out again once Inter has loaded.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ["NavigationStack(path:) { root }.navigationDestination(for:)", "<NavigationStack root path onPathChange destination>"],
          [".navigationTitle / .navigationSubtitle", "<NavigationPage title subtitle>"],
          [".navigationBarTitleDisplayMode(.inline)", 'titleDisplayMode="inline"'],
          [".scrollEdgeEffectStyle(.soft, for: .top) / .scrollEdgeEffectHidden()", 'scrollEdgeEffectStyle="soft" / scrollEdgeEffectHidden'],
          [".toolbar { ToolbarItem(placement: .topBarTrailing) { Button } }", 'toolbar={<ToolbarItem placement="topBarTrailing" title icon onAction />}'],
          ["ToolbarItemGroup / ToolbarSpacer(.fixed)", '<ToolbarItemGroup> / <ToolbarSpacer sizing="fixed">'],
          [".buttonStyle(.borderedProminent) in a toolbar", "prominent"],
          [".sharedBackgroundVisibility(.hidden)", "sharedBackground={false}"],
          ["Menu in a ToolbarItem", "menu={[...]}"],
          [".navigationBarBackButtonHidden()", "backButtonHidden"],
          [".searchable(text:) (its place in the bar)", "searchable"],
          ["NavigationLink(value:)", "<NavigationLink value> in a List, <NavigationStackLink value> outside"],
          ["@Environment(\\.dismiss) / path access", "useNavigation()"],
        ]}
      />
    </article>
  );
}

"use client";

import {
  Button,
  Label,
  LabeledContent,
  List,
  MenuItem,
  NavigationLink,
  NavigationPage,
  NavigationStack,
  Section,
  ToolbarItem,
  ToolbarItemGroup,
  ToolbarSpacer,
} from "@adamexu/glass";
import { useState } from "react";
import { Bell, Folder, Palette, Plus, Share, Shield, SlidersHorizontal, Star } from "lucide-react";
import { DocHeader, Example, MappingTable, Note, PropsTable } from "../ui";
import { Phone } from "./Phone";

type Route = "appearance" | "notifications" | "privacy";

const TITLES: Record<Route, string> = { appearance: "Display", notifications: "Alerts", privacy: "Privacy" };

function StackExample() {
  const [path, setPath] = useState<Route[]>([]);

  const detail = (route: Route) => (
    <NavigationPage
      title={TITLES[route]}
      titleDisplayMode="inline"
      toolbar={
        <>
          <ToolbarItemGroup placement="trailing">
            <ToolbarItem label="Favorite" icon={<Star size={24} strokeWidth={2} />} />
            <ToolbarItem label="Share" icon={<Share size={24} strokeWidth={2} />} />
          </ToolbarItemGroup>
          <ToolbarItem placement="bottom" label="Filter" icon={<SlidersHorizontal size={24} strokeWidth={2} />} />
          <ToolbarSpacer placement="bottom" />
          <ToolbarItem placement="bottom" role="confirm" onClick={() => setPath([])} />
        </>
      }
    >
      <List>
        <Section header="Details">
          <LabeledContent key="status" label="Status" value="On" />
          <LabeledContent key="updated" label="Updated" value="Today" />
        </Section>
        <Section>
          <Button key="reset" destructive onClick={() => setPath([])}>
            Back to Settings
          </Button>
        </Section>
      </List>
    </NavigationPage>
  );

  return (
    <Example
      backdrop="plain"
      code={`const [path, setPath] = useState<Route[]>([]);

const detail = (route: Route) => (
  <NavigationPage
    title={TITLES[route]}
    titleDisplayMode="inline"
    toolbar={
      <>
        <ToolbarItemGroup placement="trailing">
          <ToolbarItem label="Favorite" icon={<Star />} />
          <ToolbarItem label="Share" icon={<Share />} />
        </ToolbarItemGroup>
        <ToolbarItem placement="bottom" label="Filter" icon={<SlidersHorizontal />} />
        <ToolbarSpacer placement="bottom" />
        <ToolbarItem placement="bottom" role="confirm" onClick={() => setPath([])} />
      </>
    }
  >
    <List>
      <Section header="Details">
        <LabeledContent key="status" label="Status" value="On" />
        <LabeledContent key="updated" label="Updated" value="Today" />
      </Section>
      <Section>
        <Button key="reset" destructive onClick={() => setPath([])}>Back to Settings</Button>
      </Section>
    </List>
  </NavigationPage>
);

<NavigationStack<Route> path={path} onPathChange={setPath} destination={detail} aria-label="Settings">
  <NavigationPage
    title="Settings"
    toolbar={
      <ToolbarItem label="Add" icon={<Plus />} menu={
        <>
          <MenuItem icon={<Folder />}>New folder</MenuItem>
          <MenuItem icon={<Star />}>New favorite</MenuItem>
        </>
      } />
    }
  >
    <List>
      <Section>
        <NavigationLink key="appearance" value="appearance"><Label icon={<Palette />}>Display</Label></NavigationLink>
        <NavigationLink key="notifications" value="notifications"><Label icon={<Bell />}>Alerts</Label></NavigationLink>
        <NavigationLink key="privacy" value="privacy"><Label icon={<Shield />}>Privacy</Label></NavigationLink>
      </Section>
      <Section header="About">
        {Array.from({ length: 10 }, (_, i) => (
          <LabeledContent key={i} label={\`Setting \${i + 1}\`} value={i % 2 ? "On" : "Off"} />
        ))}
      </Section>
    </List>
  </NavigationPage>
</NavigationStack>`}
    >
      <Phone title="Settings">
        <NavigationStack<Route> path={path} onPathChange={setPath} destination={detail} aria-label="Settings">
          <NavigationPage
            title="Settings"
            toolbar={
              <ToolbarItem
                label="Add"
                icon={<Plus size={24} strokeWidth={2} />}
                menu={
                  <>
                    <MenuItem icon={<Folder size={20} />}>New folder</MenuItem>
                    <MenuItem icon={<Star size={20} />}>New favorite</MenuItem>
                  </>
                }
              />
            }
          >
            <List>
              <Section>
                <NavigationLink key="appearance" value="appearance">
                  <Label icon={<Palette />}>Display</Label>
                </NavigationLink>
                <NavigationLink key="notifications" value="notifications">
                  <Label icon={<Bell />}>Alerts</Label>
                </NavigationLink>
                <NavigationLink key="privacy" value="privacy">
                  <Label icon={<Shield />}>Privacy</Label>
                </NavigationLink>
              </Section>
              <Section header="About">
                {Array.from({ length: 10 }, (_, i) => (
                  <LabeledContent key={i} label={`Setting ${i + 1}`} value={i % 2 ? "On" : "Off"} />
                ))}
              </Section>
            </List>
          </NavigationPage>
        </NavigationStack>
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
        importLine={`import { NavigationLink, NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";`}
      />

      <h2>Push, swipe back, toolbars</h2>
      <p>
        Tap a row to push its page. Swipe from anywhere on a pushed page (not the bar&apos;s buttons) to go back; let go past half or with a flick to finish. Scroll
        the root page to see the large title hand over to the bar.
      </p>
      <StackExample />
      <Note>
        <code>destination</code> must return a <code>NavigationPage</code> element itself, as does the root child: the stack reads that element&apos;s props. A
        component of your own that renders a NavigationPage is read as an empty page, so build pages with a plain function, as <code>detail</code> above.
      </Note>

      <h2>The bar</h2>
      <p>
        Items run into capsules, leading from the left and trailing from the right, 12 px apart. A title centres when it clears them and leads otherwise; items
        that do not fit go under a More menu. A push slides the new page in and the bar&apos;s capsules morph to its items; give an item the same <code>id</code> (or
        label) on both pages and it moves with the morph instead of crossfading. Bar layout follows the provider&apos;s idiom, and inside a Sheet the bar takes the
        sheet&apos;s metrics.
      </p>

      <h2>Props</h2>
      <PropsTable
        title="NavigationStack"
        rows={[
          { name: "children", type: "ReactElement<NavigationPageProps>", description: "Required. The root page." },
          { name: "path", type: "T[]", description: "Controlled path past the root." },
          { name: "defaultPath", type: "T[]", description: "Initial path when uncontrolled." },
          { name: "onPathChange", type: "(path: T[]) => void", description: "Push, pop, back button, swipe back." },
          { name: "destination", type: "(value: T) => ReactElement<NavigationPageProps>", description: "The page for a value on the path." },
          { name: "backIcon", type: "ReactNode", default: "a chevron", description: "The back button's glyph (Lucide geometry by default)." },
          { name: "aria-label", type: "string", description: "Names the stack." },
          { name: "className, style", type: "string, CSSProperties", description: "On the stack's box. It fills its box." },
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
            name: "scrollEdgeEffect",
            type: '"automatic" | "soft" | "hard" | "hidden"',
            default: '"automatic"',
            description: "automatic: none at the top, hard once content is under the bar.",
          },
          { name: "toolbar", type: "ReactNode", description: "ToolbarItem, ToolbarItemGroup, ToolbarSpacer." },
          { name: "searchable", type: "boolean", description: "Places and draws a search field's capsule (phone: bottom bar; pad: last in the top bar)." },
          { name: "hideBackButton", type: "boolean", description: "No back button on this page." },
          { name: "background", type: "string", default: "system background", description: "A colour behind the content (a List sets its own)." },
          { name: "backdrop", type: "ReactNode", description: "Fixed behind the scrolling content." },
          { name: "children", type: "ReactNode", description: "Scrolls under the bar; a List here uses the page's scroll view." },
        ]}
      />
      <PropsTable
        title="ToolbarItem"
        rows={[
          { name: "placement", type: '"leading" | "trailing" | "principal" | "bottom" | "status"', default: '"trailing"', description: "Where in the bars it goes." },
          { name: "label", type: "string", description: "The title, or the accessible name of an icon item." },
          { name: "icon", type: "ReactNode", description: "24 px, currentColor (Lucide icons fit)." },
          { name: "role", type: '"close" | "confirm"', description: "Brings its own icon and label (Close, Done); confirm is prominent." },
          { name: "onClick", type: "() => void", description: "Runs on press." },
          { name: "disabled", type: "boolean", description: "Dimmed; doesn't respond." },
          { name: "tint", type: "string", description: "The item's colour." },
          { name: "prominent", type: "boolean", description: "A tinted capsule of its own." },
          { name: "sharedBackground", type: "boolean", default: "true", description: "false: no glass, out of its neighbours' capsule." },
          { name: "id", type: "string", default: "its label", description: "Keeps an item across pages so it moves with the morph." },
          { name: "menu", type: "ReactNode", description: "MenuItem, MenuSection, ...: a press opens them from the capsule." },
        ]}
      />
      <PropsTable
        title="ToolbarItemGroup, ToolbarSpacer"
        rows={[
          { name: "placement", type: "ToolbarPlacement", description: "Both: where the group or spacer goes." },
          { name: "children", type: "ReactNode", description: "ToolbarItemGroup: its items, placed together." },
          { name: "variant", type: '"flexible" | "fixed"', default: '"flexible"', description: "ToolbarSpacer: a gap that grows to fill, or a fixed one." },
        ]}
      />
      <PropsTable
        title="NavigationLink"
        rows={[
          { name: "value", type: "T", description: "Required. Pushed on the stack when pressed." },
          { name: "disabled", type: "boolean", description: "Doesn't push." },
          { name: "children", type: "ReactNode", description: "The label. In a List, a row with a chevron." },
          { name: "className, style", type: "string, CSSProperties", description: "On the link's button." },
        ]}
      />
      <PropsTable
        title="useNavigation()"
        rows={[
          { name: "path", type: "readonly T[]", description: "The current path past the root." },
          { name: "push", type: "(value: T) => void", description: "Pushes a value." },
          { name: "pop", type: "() => void", description: "Goes back one page." },
        ]}
      />
      <p>
        <code>useNavigation()</code> returns <code>null</code> outside a NavigationStack.
      </p>

      <h2>Behaviour</h2>
      <p>
        Pages beneath the top are <code>inert</code>; focus moves to the new page when it was inside the stack. Under reduced motion pages, titles and capsules
        change at once.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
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
        ]}
      />
    </article>
  );
}

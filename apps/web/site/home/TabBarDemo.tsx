"use client";

import { Button, SegmentedPicker, Tab, TabView } from "@adamexu/glass";
import { BookOpen, FoldHorizontal, House, Library, Pause, Play, Radio, Search, Smartphone, Sparkles, Tablet, UnfoldHorizontal } from "lucide-react";
import { type CSSProperties, useCallback, useState, useSyncExternalStore } from "react";
import { Device } from "../ui/Device";
import { DuoDevice } from "../ui/DuoDevice";
import { SectionHead } from "../ui/SectionHead";

const COVERS = [
  { title: "Low Tide", artist: "Harbor Choir", bg: "#ff5a1f", fg: "#121211", shape: "disc" },
  { title: "Paper Moons", artist: "The Quiet Hours", bg: "#2b55ff", fg: "#f3f2ee", shape: "bars" },
  { title: "Field Notes", artist: "Ada Lind", bg: "#ffcf33", fg: "#121211", shape: "half" },
  { title: "Night Bus", artist: "Kilometre", bg: "#121211", fg: "#ff5a1f", shape: "ring" },
  { title: "Glasshouse", artist: "Mira Sol", bg: "#18b56b", fg: "#121211", shape: "bars" },
  { title: "Overcast", artist: "North Pier", bg: "#d9d7cf", fg: "#2b55ff", shape: "disc" },
  { title: "Long Exposure", artist: "Tess & Ilo", bg: "#ff8fb1", fg: "#121211", shape: "half" },
  { title: "Static Bloom", artist: "Ferro", bg: "#2b55ff", fg: "#ffcf33", shape: "ring" },
  { title: "Small Hours", artist: "Juno Park", bg: "#ff5a1f", fg: "#f3f2ee", shape: "bars" },
  { title: "Undertow", artist: "Saltmarsh", bg: "#121211", fg: "#f3f2ee", shape: "disc" },
  { title: "Daylight Saving", artist: "Odd Weather", bg: "#ffcf33", fg: "#2b55ff", shape: "ring" },
  { title: "Slow Signal", artist: "Kilometre", bg: "#18b56b", fg: "#f3f2ee", shape: "half" },
];

function Cover({ bg, fg, shape }: { bg: string; fg: string; shape: string }) {
  return <span className={`cover cover--${shape}`} style={{ "--cover-bg": bg, "--cover-fg": fg } as CSSProperties} />;
}

function Page({ title, offset = 0 }: { title: string; offset?: number }) {
  const covers = [...COVERS.slice(offset), ...COVERS.slice(0, offset)];
  return (
    <div className="phone-page">
      <h3 className="phone-page__title">{title}</h3>
      <div className="phone-page__grid">
        {covers.map((cover) => (
          <div key={cover.title} className="album">
            <Cover {...cover} />
            <span className="album__title">{cover.title}</span>
            <span className="album__artist">{cover.artist}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function NowPlaying() {
  const [playing, setPlaying] = useState(true);
  const Icon = playing ? Pause : Play;
  return (
    <div className="now-playing">
      <Cover bg="#ff5a1f" fg="#121211" shape="disc" />
      <span className="now-playing__text">
        <span>Low Tide</span>
        <span>Harbor Choir</span>
      </span>
      <button type="button" className="now-playing__button" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>
        <Icon size={20} strokeWidth={2} fill="currentColor" />
      </button>
    </div>
  );
}

const WIDE = "(min-width: 1100px)";
const FOLD_BUTTON = "tabbar-unfold";
const subscribeWide = (changed: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

const icon = (Icon: typeof House) => <Icon size={24} strokeWidth={2} />;

export const PAGES = (
  <>
    <Tab value="home" title="Home" icon={icon(House)}>
      <Page title="Home" />
    </Tab>
    <Tab value="new" title="New" icon={icon(Sparkles)} badge={3}>
      <Page title="New" offset={4} />
    </Tab>
    <Tab value="radio" title="Radio" icon={icon(Radio)}>
      <Page title="Radio" offset={7} />
    </Tab>
    <Tab value="library" title="Library" icon={icon(Library)}>
      <Page title="Library" offset={2} />
    </Tab>
    <Tab value="search" role="search" title="Search" icon={icon(Search)}>
      <Page title="Search" offset={9} />
    </Tab>
  </>
);

export function TabBarDemo() {
  const wide = useSyncExternalStore(
    subscribeWide,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  const [layout, setLayout] = useState<"phone" | "pad" | "duo">("phone");
  const [unfolded, setUnfolded] = useState(false);
  const [selection, setSelection] = useState("home");
  const pad = wide && layout === "pad";
  const duo = wide && layout === "duo";
  const duoScreen = useCallback(
    () => (
      <TabView selection={selection} onSelectionChange={setSelection} idiom="duo">
        {PAGES}
      </TabView>
    ),
    [selection],
  );

  return (
    <section className="section section--tabbar" aria-labelledby="tabbar-title">
      <div className="wrap tabbar">
        <div className="tabbar__copy">
          <SectionHead id="tabbar-title" index="02" kicker="The headline component" title="The tab bar, all of it.">
            <p>
              Press and slide across it and a lens follows your finger. Scroll and it shrinks into the selected tab. An accessory rides above it, search splits
              off into its own circle, and on a tablet it becomes a floating top bar with a sidebar.
            </p>
          </SectionHead>
          <ul className="ticks">
            <li>Lens drag with the measured lift, stretch and springs</li>
            <li>Minimize on scroll, bottom accessory, badges, More list</li>
            <li>Tablet top bar and sidebar, keyboard and screen reader support</li>
          </ul>
          {wide ? (
            <div className="tabbar__toggle">
              <SegmentedPicker
                aria-label="Layout"
                fixed
                segments={[
                  { value: "phone", label: "Phone", icon: <Smartphone size={17} strokeWidth={2} /> },
                  { value: "pad", label: "Tablet", icon: <Tablet size={17} strokeWidth={2} /> },
                  { value: "duo", label: "Duo", icon: <BookOpen size={17} strokeWidth={2} /> },
                ]}
                selection={layout}
                onChange={setLayout}
              />
              {duo ? (
                <Button id={FOLD_BUTTON} buttonStyle="glass" icon={unfolded ? FoldHorizontal : UnfoldHorizontal} aria-pressed={unfolded} onClick={() => setUnfolded((u) => !u)}>
                  Unfold
                </Button>
              ) : null}
            </div>
          ) : null}
          <pre className="snippet mono">{`<TabView selection={tab} onSelectionChange={setTab}
  minimizeBehavior="onScrollDown"
  bottomAccessory={<NowPlaying />}>
  <Tab value="home" title="Home" icon={<House />}>…</Tab>
  <Tab value="search" role="search" …>…</Tab>
</TabView>`}</pre>
        </div>
        {duo ? (
          <DuoDevice open={unfolded} focusFallback={FOLD_BUTTON}>{duoScreen}</DuoDevice>
        ) : (
          <Device key={pad ? "pad" : "phone"} idiom={pad ? "pad" : "phone"}>
            <TabView
              selection={selection}
              onSelectionChange={setSelection}
              idiom={pad ? "pad" : "phone"}
              tabViewStyle={pad ? "sidebarAdaptable" : "automatic"}
              minimizeBehavior="onScrollDown"
              bottomAccessory={pad ? undefined : <NowPlaying />}
            >
              {PAGES}
            </TabView>
          </Device>
        )}
      </div>
    </section>
  );
}

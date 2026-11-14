"use client";

import { Download, Folder, Heart, House, Image as ImageIcon, Inbox, Layers, Library, Music, Play, Radio, Search, Settings, Star, Trash2, User } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { GlassProvider } from "@adamexu/glass";
import { Tab, TabSection, TabView } from "@adamexu/glass";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { parseTabBarParameters, TAB_BAR_PARAMETER_HELP, TAB_SPECS } from "./tabbar-params";

const ICONS = { house: House, library: Library, radio: Radio, star: Star, inbox: Inbox, music: Music, image: ImageIcon, settings: Settings };

const WIDE = "(min-width: 668px)";
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const query = matchMedia(WIDE);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(WIDE).matches,
    () => false,
  );

/** The same two-band picture as the SwiftUI fixture's (`PhotosController.thumbnail`), `hue` 0-1. */
function thumbnail(hue: number) {
  const band = (h: number, s: number, l: number) => `hsl(${h * 360} ${s}% ${l}%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="${band(hue, 45, 54)}"/><rect y="28" width="48" height="20" fill="${band(hue + 0.1, 53, 29)}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const ALBUMS = [
  { title: "Wallpapers", hue: 0.05 },
  { title: "Pets", hue: 0.15 },
  { title: "Road trips", hue: 0.3 },
  { title: "neighborhood garden tour", hue: 0.1 },
  { title: "rainy day walks", hue: 0.6 },
];

/**
 * Tabs as Photos' sidebar has them (`-demo photos` on iOS). Library and Collections are fixed; Pinned and Albums are sidebar sections of tabs
 * that start off the bar and can be dragged onto it. The delete controls, thumbnails, lock and two-line titles are `UITabSidebarItem`'s.
 */
function usePhotosTabs(page: ReactNode) {
  const [albums, setAlbums] = useState(ALBUMS);
  const icon = (Icon: typeof House) => <Icon size={24} strokeWidth={2} />;
  const pinned = [
    { title: "Favorites", Icon: Heart },
    { title: "Recently Saved", Icon: Download },
    { title: "Screenshots", Icon: ImageIcon },
    { title: "People", Icon: User },
    { title: "Recently Deleted", Icon: Trash2 },
  ];
  return (
    <>
      <Tab value={0} title="Library" icon={icon(ImageIcon)} customizationId="library" customizationBehavior="disabled">
        {page}
      </Tab>
      <Tab value={1} title="Collections" icon={icon(Layers)} badge={1} customizationId="collections" customizationBehavior="disabled">
        {page}
      </Tab>
      <TabSection title="Pinned" customizationId="pinned" tabPlacement="sidebarOnly">
        {pinned.map(({ title, Icon }, i) => (
          <Tab
            key={title}
            value={10 + i}
            title={title}
            icon={icon(Icon)}
            customizationId={title}
            customizationBehavior="reorderable"
            tabPlacement="optional"
            sidebarItem={title === "Recently Deleted" ? { wraps: true, locked: true } : undefined}
          >
            {page}
          </Tab>
        ))}
      </TabSection>
      <TabSection title="Albums" customizationId="albums" tabPlacement="sidebarOnly">
        <Tab value={20} title="All Albums" icon={icon(Folder)} customizationId="All Albums" customizationBehavior="reorderable" tabPlacement="optional" sidebarItem={{ fixedInSection: true }}>
          {page}
        </Tab>
        {albums.map((album) => (
          <Tab
            key={album.title}
            value={album.title}
            title={album.title}
            icon={null}
            customizationId={album.title}
            customizationBehavior="reorderable"
            tabPlacement="optional"
            sidebarItem={{ thumbnail: thumbnail(album.hue), wraps: true, onDelete: () => setAlbums((all) => all.filter((a) => a !== album)) }}
          >
            {page}
          </Tab>
        ))}
      </TabSection>
    </>
  );
}

/** Web side of the iOS `TabBarFixtureView`: a TabView over a tiled backdrop. */
export function TabBarFixture() {
  const parameters = parseTabBarParameters(useSearchParams());
  const wide = useWide();
  const demo = parameters.demo === "photos" || (parameters.demo === "auto" && wide);
  const photos = usePhotosTabs(<Page backdrop={parameters.backdrop} content={parameters.content} />);
  const [selection, setSelection] = useState<number | string>(parameters.selected);
  const specs = TAB_SPECS.slice(0, parameters.tabs);
  const tab = (index: number) => {
    const spec = specs[index];
    const Icon = ICONS[spec.icon];
    return (
      <Tab key={index} value={index} title={spec.title} icon={<Icon size={24} strokeWidth={2} />} badge={parameters.badges[index]}>
        <Page backdrop={parameters.backdrop} content={parameters.content} />
      </Tab>
    );
  };
  const indices = specs.map((_, i) => i);

  return (
    <main data-scheme={parameters.scheme} style={{ position: "fixed", inset: 0, colorScheme: parameters.scheme }}>
      <GlassProvider scheme={parameters.scheme} tintAmount={parameters.tintAmount}>
        <TabView
          selection={selection}
          onSelectionChange={setSelection}
          tabViewStyle={demo ? "sidebarAdaptable" : parameters.style}
          minimizeBehavior={parameters.minimize}
          bottomAccessory={parameters.accessory ? <NowPlaying /> : undefined}
          idiom={parameters.idiom}
          defaultTabBarPlacement={parameters.placement}
          safeAreaInsets={parameters.safe}
          debugCellWidths={parameters.cells}
          customization={parameters.customize}
          debugEditing={parameters.editing}
          sidebarFocus={parameters.focus}
        >
          {demo ? (
            photos
          ) : parameters.sections && specs.length > 2 ? (
            <>
              {indices.slice(0, 2).map(tab)}
              <TabSection title="Collections">{indices.slice(2).map(tab)}</TabSection>
            </>
          ) : (
            indices.map(tab)
          )}
          {parameters.search ? (
            <Tab value={specs.length} role="search" title="Search" icon={<Search size={24} strokeWidth={2} />}>
              <Page backdrop={parameters.backdrop} content={parameters.content} />
            </Tab>
          ) : null}
        </TabView>
      </GlassProvider>
      {parameters.help ? <ParameterHelp /> : null}
    </main>
  );
}

/** `?help=1`: every query parameter, its values and default. */
function ParameterHelp() {
  return (
    <div
      style={{
        position: "absolute",
        left: 16,
        top: 16,
        maxWidth: "calc(100% - 32px)",
        maxHeight: "calc(100% - 32px)",
        overflow: "auto",
        padding: "12px 16px",
        borderRadius: 12,
        background: "rgba(0, 0, 0, 0.82)",
        color: "#fff",
        font: "13px/1.45 Inter, sans-serif",
        zIndex: 10,
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 6 }}>/tabbar parameters</div>
      <table style={{ borderCollapse: "collapse" }}>
        <tbody>
          {TAB_BAR_PARAMETER_HELP.map(([name, values, fallback]) => (
            <tr key={name}>
              <td style={{ paddingRight: 14, fontWeight: 600, verticalAlign: "top" }}>{name}</td>
              <td style={{ paddingRight: 14, verticalAlign: "top", opacity: 0.85 }}>{values}</td>
              <td style={{ verticalAlign: "top", opacity: 0.65 }}>{fallback}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The fixture's `.tabViewBottomAccessory`: HStack(spacing: 12) { music; "Now Playing" (Inter SemiBold 15); Spacer; play }.padding(.horizontal, 16). */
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

/** A tab's content: the backdrop tiled 1:1 from the top-left, scrollable; or (`list`) cards laid out in the safe area. */
function Page({ backdrop, content }: { backdrop: string; content: "backdrop" | "list" }) {
  if (content === "list") {
    return (
      <div style={{ position: "absolute", inset: 0, overflowY: "auto", scrollbarWidth: "none", background: "#fff" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            paddingLeft: "calc(var(--tab-view-inset-left, 0px) + 20px)",
            paddingTop: "calc(var(--tab-view-inset-top, 0px) + 20px)",
          }}
        >
          {Array.from({ length: 40 }, (_, i) => (
            <div key={i} style={{ width: 120, height: 40, flex: "none", background: "#FF00FF" }} />
          ))}
        </div>
      </div>
    );
  }
  const isColor = backdrop.startsWith("#");
  return (
    <div style={{ position: "absolute", inset: 0, overflowY: "auto", scrollbarWidth: "none" }}>
      <div
        style={{
          height: 4000,
          background: isColor ? backdrop : `url(/backdrops/${backdrop}.png) 0 0 / 402px 874px repeat`,
        }}
      />
    </div>
  );
}

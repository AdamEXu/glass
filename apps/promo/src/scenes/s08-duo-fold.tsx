import { GlassProvider, TabView } from "@adamexu/glass";
import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import siteCss from "../../../web/app/(site)/site.css?inline";
import resetCss from "../../../web/app/globals.css?inline";
import { PAGES } from "../../../web/site/home/TabBarDemo";
import { DuoDevice } from "../../../web/site/ui/DuoDevice";
import { ease, Timeline } from "../timeline";

export const SHOT = { start: 1380, frames: 300 };
export const OPEN_AT = 16;
export const SCROLL = { from: 120, to: 240, distance: 180 };

const STAGE_CSS = `
:root { --site-inter: Inter; }
.promo-s08 { position: fixed; inset: 0; background: var(--bg); }
.promo-s08 .duo { width: 1920px; height: 1080px; }
`;

let open = false;
const listeners = new Set<() => void>();
const setOpen = (next: boolean) => {
  open = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

const innerHome = () =>
  [...document.querySelectorAll<HTMLElement>(".duo__screen--inner .phone-page")].find((page) => page.querySelector(".phone-page__title")?.textContent === "Home");

const timeline = new Timeline();
timeline.at(OPEN_AT, () => setOpen(true));
for (let frame = SCROLL.from + 1; frame <= SCROLL.to; frame++) {
  const t = ease.inOutSine((frame - SCROLL.from) / (SCROLL.to - SCROLL.from));
  timeline.at(frame, () => {
    const page = innerHome();
    if (!page) throw new Error("promo: no inner Home page");
    page.scrollTop = SCROLL.distance * t;
  });
}

export const scene = { ...timeline.scene(90, SHOT.frames, 1), viewport: { width: 1920, height: 1080, scale: 3 } };

export function DuoFold() {
  const unfolded = useSyncExternalStore(subscribe, () => open);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = "light";
    const style = document.createElement("style");
    style.textContent = `${resetCss}\n${siteCss}\n${STAGE_CSS}`;
    document.head.append(style);
    return () => style.remove();
  }, []);
  const screen = useCallback(
    () => (
      <TabView selection="home" idiom="duo">
        {PAGES}
      </TabView>
    ),
    [],
  );
  return (
    <GlassProvider scheme="light" tintAmount={0.5}>
      <div className="promo-s08">
        <DuoDevice open={unfolded} time="10:30">
          {screen}
        </DuoDevice>
      </div>
    </GlassProvider>
  );
}

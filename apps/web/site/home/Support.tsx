import { AppWindow, Check, Globe, Minus } from "lucide-react";
import { SectionHead } from "../ui/SectionHead";

const YES = ["Chrome", "Edge", "Arc", "Brave", "Opera", "Android Chrome", "Electron"];
const NO = ["Safari", "Firefox", "Every browser on iOS"];

export function Support() {
  return (
    <section className="section" aria-labelledby="support-title" id="support">
      <div className="wrap">
        <SectionHead id="support-title" index="09" kicker="Browser support" title="Built for Chromium. Made for Electron.">
          <p>
            The glass is SVG filters running as backdrop filters, which only Chromium draws. Other browsers are not supported, and there is no fallback, so ship
            it where Chromium is the renderer.
          </p>
        </SectionHead>
        <div className="support">
          <div className="support__col">
            <h3>
              <Check size={20} strokeWidth={2.5} /> Supported
            </h3>
            <ul>
              {YES.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
          <div className="support__col support__col--muted">
            <h3>
              <Minus size={20} strokeWidth={2.5} /> Not supported
            </h3>
            <ul>
              {NO.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
          <div className="support__electron">
            <AppWindow size={28} strokeWidth={1.75} />
            <h3>A great fit for desktop apps</h3>
            <p>
              Electron ships Chromium, so every user gets the real glass. The maps build in module workers your bundler emits with the renderer, so a strict CSP
              only has to allow workers from your own origin. The repo has a working example.
            </p>
          </div>
          <div className="support__electron support__electron--quiet">
            <Globe size={28} strokeWidth={1.75} />
            <h3>Check before you ship</h3>
            <p>
              The package has no fallback and does not check the browser. This site reads Chromium's UA brands and shows a note in other browsers. Do the same in
              your app if it can open outside Chromium.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

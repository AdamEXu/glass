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
            The glass is SVG filters running as backdrop filters, which only Chromium draws. Everywhere else you get a frosted fallback with the same layout, the
            same press and the same motion, so nothing breaks.
          </p>
        </SectionHead>
        <div className="support">
          <div className="support__col">
            <h3>
              <Check size={20} strokeWidth={2.5} /> Glass
            </h3>
            <ul>
              {YES.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
          <div className="support__col support__col--muted">
            <h3>
              <Minus size={20} strokeWidth={2.5} /> Frosted fallback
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
              Electron ships Chromium, so every user gets the real glass. Load your renderer from <span className="mono">file://</span> with a strict CSP and pass{" "}
              <span className="mono">workerUrl</span>, or allow <span className="mono">worker-src blob:</span>. The repo has a working example.
            </p>
          </div>
          <div className="support__electron support__electron--quiet">
            <Globe size={28} strokeWidth={1.75} />
            <h3>Graceful everywhere else</h3>
            <p>
              Detection reads Chromium's UA brands. Reduced transparency draws an opaque material and reduced motion settles controls at once, in every browser.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

import { SectionHead } from "../ui/SectionHead";

const STAGES = [
  { n: "1", name: "Frost", body: "A blur sized from tables measured per glass size, so a small button and a big panel frost the way iOS frosts them." },
  {
    n: "2",
    name: "Lens and glow",
    body: "Displacement maps bend the backdrop at the rim. Light gathers from just outside the edge, as it does on the device.",
  },
  {
    n: "3",
    name: "Tone, chroma, tint",
    body: "A fitted colour finish for light and dark, at any tint amount from clear to tinted, plus your own tint colour.",
  },
];

const FACTS = [
  {
    value: "3",
    unit: "stages",
    body: "Three stacked backdrop-filter layers per glass, a fourth when tinted, each changing pixels only inside its shape. Splitting the one big filter took a scrolling tablet bar from 30 to 120 fps.",
  },
  {
    value: "4",
    unit: "workers",
    body: "Glass maps rasterize in a pool of up to four module workers, and the controls' lenses in workers of their own. A worker that cannot load hands its jobs to the main thread.",
  },
  { value: "Gray", unit: "only", body: "Chrome colour-manages filter images into the display profile. Only grays survive that, so every map is gray." },
  { value: "sRGB", unit: "math", body: "On a P3 display the filter sees P3 values. Every fitted step converts to sRGB first and back at the end." },
  {
    value: "0",
    unit: "passes",
    body: "Glass in a list row moves with everything it reads, so at rest it is baked into the scroller's own tiles and scrolling it costs nothing.",
  },
  { value: "~110", unit: "per frame", body: "Graphite render passes Chrome fits in a 120 Hz frame. A live glass takes 65 to 95 of them." },
];

export function HowItWorks() {
  return (
    <section className="section section--dark" aria-labelledby="how-title" id="how">
      <div className="wrap">
        <SectionHead id="how-title" index="08" kicker="How it works" title="Measured, not eyeballed.">
          <p>
            Every number in the material came from the simulator: fields read with phase-shifted stripes, springs fitted from frame-by-frame films, colours
            sampled over black, gray and white. Then it had to run at 120 Hz in a browser.
          </p>
        </SectionHead>
        <ol className="stages">
          {STAGES.map((stage) => (
            <li key={stage.n}>
              <span className="stages__n mono">{stage.n}</span>
              <h3>{stage.name}</h3>
              <p>{stage.body}</p>
            </li>
          ))}
        </ol>
        <dl className="facts">
          {FACTS.map((fact) => (
            <div key={fact.body}>
              <dt>
                <span className="facts__value">{fact.value}</span>
                <span className="facts__unit mono">{fact.unit}</span>
              </dt>
              <dd>{fact.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

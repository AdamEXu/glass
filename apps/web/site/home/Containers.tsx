"use client";

import { Button, Glass, GlassContainer, GlassSurface } from "@adamexu/glass";
import { Bookmark, Heart, MessageCircle, Plus, Share, X } from "lucide-react";
import { useRef, useState } from "react";
import { SectionHead } from "../ui/SectionHead";
import { useNear } from "../ui/useNear";

const ACTIONS = [
  { id: "heart", Icon: Heart, label: "Like" },
  { id: "comment", Icon: MessageCircle, label: "Comment" },
  { id: "save", Icon: Bookmark, label: "Save" },
  { id: "share", Icon: Share, label: "Share" },
];

const SIZE = 72;
const GAP = 16;

export function Containers() {
  const stage = useRef<HTMLDivElement>(null);
  const near = useNear(stage, "200px 0px");
  const [open, setOpen] = useState(false);
  const [merged, setMerged] = useState(true);
  const gap = merged ? 4 : GAP + 24;
  const width = (ACTIONS.length + 1) * SIZE + ACTIONS.length * gap;
  const rest = (width - SIZE) / 2;

  return (
    <section className="section" aria-labelledby="containers-title">
      <div className="wrap">
        <SectionHead id="containers-title" index="06" kicker="Containers" title="Glass that merges and morphs.">
          <p>
            Inside a GlassContainer, nearby glass melts together and changes shape as one piece, the way iOS draws it: a single signed-distance field, one
            filter for the whole group.
          </p>
        </SectionHead>
        <GlassSurface rigid className="stage stage--containers" ref={stage}>
          <div className="stage__art" aria-hidden="true">
            <span className="stage__stripes" />
            <span className="stage__disc stage__disc--small" />
          </div>
          <div className="morph" style={{ width, height: SIZE }}>
            {near ? (
              <GlassContainer spacing={20} animation="bouncy" style={{ position: "relative", width, height: SIZE }}>
                {ACTIONS.map(({ id, Icon, label }, i) => (
                  <Glass
                    key={id}
                    glassId={id}
                    shape="circle"
                    width={SIZE}
                    height={SIZE}
                    interactive
                    role="button"
                    aria-label={label}
                    tabIndex={open ? 0 : -1}
                    className="morph__item"
                    style={{ position: "absolute", top: 0, left: open ? i * (SIZE + gap) : rest, pointerEvents: open ? undefined : "none" }}
                  >
                    <span className="morph__icon" data-hidden={open ? undefined : ""}>
                      <Icon size={26} strokeWidth={2} />
                    </span>
                  </Glass>
                ))}
                <Glass
                  glassId="toggle"
                  shape="circle"
                  width={SIZE}
                  height={SIZE}
                  interactive
                  role="button"
                  tabIndex={0}
                  aria-label={open ? "Collapse" : "Expand"}
                  aria-expanded={open}
                  className="morph__item morph__toggle"
                  style={{ position: "absolute", top: 0, left: open ? ACTIONS.length * (SIZE + gap) : rest }}
                  onClick={() => setOpen((o) => !o)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOpen((o) => !o);
                    }
                  }}
                >
                  {open ? <X size={28} strokeWidth={2} /> : <Plus size={28} strokeWidth={2} />}
                </Glass>
              </GlassContainer>
            ) : null}
          </div>
          <div className="stage__controls">
            <Button variant="glass" onClick={() => setOpen((o) => !o)}>
              {open ? "Collapse" : "Expand"}
            </Button>
            <Button variant="glass" onClick={() => setMerged((m) => !m)}>
              {merged ? "Spread apart" : "Bring together"}
            </Button>
          </div>
        </GlassSurface>
      </div>
    </section>
  );
}

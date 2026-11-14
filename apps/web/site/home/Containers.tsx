"use client";

import { Button, GlassEffect, GlassEffectContainer } from "@adamexu/glass";
import { Bookmark, Heart, MessageCircle, Plus, Share } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { SectionHead } from "../ui/SectionHead";

const ICON = { size: 26, strokeWidth: 2 } as const;

const ACTIONS = [
  { id: "heart", label: "Like", icon: <Heart {...ICON} /> },
  { id: "comment", label: "Comment", icon: <MessageCircle {...ICON} /> },
  { id: "save", label: "Save", icon: <Bookmark {...ICON} /> },
  { id: "share", label: "Share", icon: <Share {...ICON} /> },
];

const SIZE = 72;

function GlassButton({ label, onClick, ...glass }: { label: string; onClick: () => void } & ComponentProps<typeof GlassEffect>) {
  return (
    <button type="button" aria-label={label} title={label} className="morph__button" onClick={onClick}>
      <GlassEffect {...glass} />
    </button>
  );
}

export function Containers() {
  const [expanded, setExpanded] = useState(false);
  const [merged, setMerged] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <section className="section" aria-labelledby="containers-title">
      <div className="wrap">
        <SectionHead id="containers-title" index="06" kicker="Containers" title="Glass that merges and morphs.">
          <p>
            Inside a GlassEffectContainer, nearby glass melts together and changes shape as one piece, the way iOS draws it: a single signed-distance field, one
            filter for the whole group.
          </p>
        </SectionHead>
        <div className="stage stage--containers">
          <div className="stage__art" aria-hidden="true">
            <span className="stage__stripes" />
            <span className="stage__disc stage__disc--small" />
          </div>
          <div data-snap className="morph">
            <GlassEffectContainer spacing={20} animation="bouncy" className="morph__container" style={{ gap: merged ? 4 : 40 }}>
              {expanded
                ? ACTIONS.map((action) => (
                    <GlassButton
                      key={action.id}
                      id={action.id}
                      label={action.label}
                      onClick={() => setPicked(action.id)}
                      shape={{ type: "circle" }}
                      glass={{ interactive: true, tint: picked === action.id ? "#ff5a1f" : undefined }}
                      width={SIZE}
                      height={SIZE}
                    >
                      <span className="morph__icon" style={{ color: picked === action.id ? "#fff" : undefined }}>
                        {action.icon}
                      </span>
                    </GlassButton>
                  ))
                : null}
              <GlassButton
                key="toggle"
                id="toggle"
                label={expanded ? "Collapse" : "Expand"}
                onClick={() => setExpanded(!expanded)}
                shape={{ type: "circle" }}
                glass={{ interactive: true }}
                width={SIZE}
                height={SIZE}
              >
                <Plus size={28} strokeWidth={2} className="morph__plus" data-open={expanded || undefined} />
              </GlassButton>
            </GlassEffectContainer>
          </div>
          <div data-snap className="stage__controls">
            <Button buttonStyle="glass" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Collapse" : "Expand"}
            </Button>
            <Button
              buttonStyle="glass"
              onClick={() => {
                setMerged((m) => !m);
                setExpanded(true);
              }}
            >
              {merged ? "Spread apart" : "Bring together"}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

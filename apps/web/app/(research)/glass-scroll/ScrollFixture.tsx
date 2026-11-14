"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Backdrop, type BackdropId } from "@/demos/Backdrop";
import { Button } from "@adamexu/glass";
import { GlassEffect } from "@adamexu/glass";
import { GlassEffectContainer } from "@adamexu/glass";
import { GlassGroup } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import "@/demos/demo.css";

function Page() {
  const q = useSearchParams();
  const n = Number(q.get("n") ?? 25);
  const containers = Number(q.get("containers") ?? 0);
  const backdrop = (q.get("backdrop") ?? "mosaic") as BackdropId;
  const width = Number(q.get("w") ?? 120);
  const height = Number(q.get("h") ?? 44);
  const gap = Number(q.get("gap") ?? 100);
  // pinned: the glass stays put and the backdrop scrolls under it (a toolbar over a page); else it scrolls with the page.
  const pinned = q.get("pinned") === "1";
  const one = q.get("one");
  const bands = Number(q.get("bands") ?? 0);
  // buttons=1: a sample of every glass button (sizes, tints, shapes, clear), for pixel comparisons.
  const grid = q.get("buttons") === "1" ? (
    <div style={{ display: "flex", flexWrap: "wrap", gap, alignItems: "center" }}>
      {(["mini", "small", "regular", "large", "extraLarge"] as const).flatMap((size) => [
        <Button key={size} buttonStyle="glass" controlSize={size}>{size}</Button>,
        <Button key={`${size}p`} buttonStyle="glassProminent" controlSize={size}>{size}</Button>,
        <Button key={`${size}c`} buttonStyle="glass" glass="clear" controlSize={size}>{size}</Button>,
      ])}
      {["#30d158", "#ff9f0a", "#ff375f"].map((tint) => <Button key={tint} buttonStyle="glass" tint={tint}>Tinted</Button>)}
      <Button buttonStyle="glass" borderShape="circle" controlSize="large">O</Button>
      <Button buttonStyle="glass" borderShape="roundedRectangle" controlSize="large">Rounded</Button>
    </div>
  ) : (
    <div style={{ display: "flex", flexWrap: "wrap", gap }}>
      {Array.from({ length: n }, (_, i) => (
        <GlassEffect key={i} width={width} height={height} margin={q.get("margin") ? Number(q.get("margin")) : undefined} scales={q.get("scales") === "1"} glass={{ interactive: q.get("interactive") === "1", tint: q.get("tint") ?? undefined }}>
          {i}
        </GlassEffect>
      ))}
    </div>
  );
  return (
    <GlassProvider scheme="light">
      <main className="demo" data-scheme="light" style={{ position: "relative", isolation: "isolate", minHeight: "600vh" }}>
        <Backdrop id={backdrop} scheme="light" scrolls />
        <div style={pinned ? { position: "fixed", top: Number(q.get("top") ?? 40), left: Number(q.get("left") ?? 40), right: 40 } : { padding: "1200px 40px" }}>
          {q.get("group") === "1" ? (
            <GlassGroup>{grid}</GlassGroup>
          ) : bands ? (
            Array.from({ length: bands }, (_, b) => (
              <div key={b} style={{ marginBottom: gap }}>
                <GlassEffectContainer spacing={8} animation={null}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap }}>
                    {Array.from({ length: n }, (_, i) => (
                      <GlassEffect key={i} width={width} height={height}>
                        {i}
                      </GlassEffect>
                    ))}
                  </div>
                </GlassEffectContainer>
              </div>
            ))
          ) : one ? (
            <GlassEffectContainer spacing={8} animation={null} draggable={one === "live"}>
              {grid}
            </GlassEffectContainer>
          ) : (
            grid
          )}
          {Array.from({ length: containers }, (_, i) => (
            <div key={i} style={{ marginTop: gap }}>
              <GlassEffectContainer spacing={24} animation={null}>
                <div style={{ display: "flex", gap: 8 }}>
                  <GlassEffect width={64} height={64} shape={{ type: "circle" }}>
                    a
                  </GlassEffect>
                  <GlassEffect width={160} height={64}>
                    b
                  </GlassEffect>
                  <GlassEffect width={64} height={64} shape={{ type: "circle" }}>
                    c
                  </GlassEffect>
                </div>
              </GlassEffectContainer>
            </div>
          ))}
        </div>
      </main>
    </GlassProvider>
  );
}

export function ScrollFixture() {
  return (
    <Suspense>
      <Page />
    </Suspense>
  );
}

"use client";

import { ArrowUpRight, ChevronLeft, Heart, House, Layers, Library, Plus, Radio, Search, Share, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { GlassEffect } from "@adamexu/glass";
import { GlassEffectContainer } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { SegmentedPicker } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import "./demo.css";

const ICON = { size: 22, strokeWidth: 2 } as const;

const PREVIEW_BACKGROUNDS = {
  warm: "repeating-linear-gradient(135deg, rgba(255,255,255,0.75) 0 14px, transparent 14px 36px), linear-gradient(90deg, #ff375f, #ff9f0a, #ffd60a)",
  cool: "repeating-linear-gradient(45deg, rgba(255,255,255,0.7) 0 14px, transparent 14px 36px), linear-gradient(90deg, #30d158, #64d2ff, #5e5ce6)",
  bars: "url(/backdrops/bars.png) 0 0 / 402px 874px",
  type: "#fff",
};

type Demo = { href: string; title: string; description: string; preview: ReactNode; background: string };

const DEMOS: Demo[] = [
  {
    href: "/app",
    title: "GlassDemo app",
    description: "The whole SwiftUI GlassDemo app rebuilt from these components, screen for screen: Controls, Input, Pickers and Presentation in a real TabView. A browser window is an iPad window; ?idiom=phone and ?idiom=duo show those frames.",
    background: PREVIEW_BACKGROUNDS.bars,
    preview: (
      <GlassEffect width={132} height={52}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 17 }}>
          <Layers {...ICON} />
          App
        </span>
      </GlassEffect>
    ),
  },
  {
    href: "/demo/buttons",
    title: "Buttons",
    description: "Every Button style, control size, border shape and role, with tints, clear glass and disabled states, over a scrolling backdrop. Press them.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <GlassEffect width={132} height={52}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 17 }}>
          <Heart {...ICON} />
          Button
        </span>
      </GlassEffect>
    ),
  },
  {
    href: "/demo/switch",
    title: "Switch",
    description: "SwiftUI's Toggle: the thumb lifts into a clear glass droplet under the finger, refracts the track and what's behind it, and the value changes on release.",
    background: PREVIEW_BACKGROUNDS.cool,
    preview: <Toggle defaultOn aria-label="Preview switch" />,
  },
  {
    href: "/demo/slider",
    title: "Slider",
    description: "SwiftUI's Slider: the thumb lifts into a glass droplet, mirrors at its rim, stretches with speed and runs on when thrown.",
    background: PREVIEW_BACKGROUNDS.cool,
    preview: <Slider defaultValue={0.6} aria-label="Preview slider" style={{ width: 160 }} />,
  },
  {
    href: "/demo/segmented",
    title: "Segmented control",
    description: "SwiftUI's segmented Picker: the selection lifts into a clear glass droplet you can drag, refracts the labels and the backdrop, and picks the nearest segment on release.",
    background: PREVIEW_BACKGROUNDS.cool,
    preview: <SegmentedPicker aria-label="Preview segmented control" segments={["One", "Two", "Three"].map((label, value) => ({ value, label }))} defaultSelection={1} style={{ width: 190 }} />,
  },
  {
    href: "/demo/navigation",
    title: "Navigation bar",
    description: "NavigationStack and toolbars: large titles that scroll away, the scroll edge effect over long content, push, pop and swipe back with glass that morphs between pages, iPhone, iPad windows and the Duo's vertical controls.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <GlassEffectContainer spacing={12} animation={null} style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <GlassEffect shape={{ type: "circle" }} width={44} height={44}>
          <ChevronLeft {...ICON} />
        </GlassEffect>
        <GlassEffect width={100} height={44}>
          <span style={{ display: "flex", gap: 30 }}>
            <Plus {...ICON} />
            <Share {...ICON} />
          </span>
        </GlassEffect>
      </GlassEffectContainer>
    ),
  },
  {
    href: "/demo/sheet",
    title: "Sheet",
    description: ".sheet with detents and .fullScreenCover: glass floating at medium, opaque at large, a drag that follows every frame, flicks, rubber band, a NavigationStack and List inside. iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.cool,
    preview: (
      <span style={{ display: "grid", gap: 8, justifyItems: "center", width: 170, padding: "6px 10px 14px", borderRadius: "22px 22px 26px 26px", background: "rgba(255,255,255,.72)", color: "#000", font: "400 13px Inter, sans-serif" }}>
        <span style={{ width: 34, height: 3, borderRadius: 2, background: "rgba(0,0,0,.3)" }} />
        <b style={{ fontWeight: 600 }}>Sheet</b>
        <span style={{ width: "100%", padding: "8px 10px", borderRadius: 12, background: "rgba(0,0,0,.08)" }}>Item 1</span>
      </span>
    ),
  },
  {
    href: "/demo/presentation",
    title: "Alert, Dialog and Popover",
    description: ".alert, .confirmationDialog and .popover from a real glass button: dim, placement, tail, press and drag between buttons, a tap outside. iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", gap: 6, width: 170, padding: 12, borderRadius: 22, background: "rgba(255,255,255,.72)", color: "#000", font: "400 13px Inter, sans-serif", textAlign: "center" }}>
        <b style={{ fontWeight: 600 }}>Delete Item?</b>
        <span style={{ display: "flex", gap: 6 }}>
          <span style={{ flex: 1, padding: "6px 0", borderRadius: 14, background: "rgba(0,0,0,.1)" }}>Cancel</span>
          <span style={{ flex: 1, padding: "6px 0", borderRadius: 14, background: "rgba(0,0,0,.1)", color: "#d22" }}>Delete</span>
        </span>
      </span>
    ),
  },
  {
    href: "/demo/menu",
    title: "Menu",
    description: "Menu, .contextMenu and menu Picker: the morph out of the source, press and drag on to a row, submenus, a toolbar's More, a List row, a long press. iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", gap: 2, width: 150, padding: 8, borderRadius: 18, background: "rgba(255,255,255,.72)", color: "#000", font: "400 13px Inter, sans-serif", textAlign: "left" }}>
        {["Copy", "Share", "Favorite"].map((t) => (
          <span key={t} style={{ padding: "5px 10px" }}>
            {t}
          </span>
        ))}
      </span>
    ),
  },
  {
    href: "/demo/list",
    title: "List and Form",
    description: "List and Form in a real NavigationStack: inset grouped, grouped, plain and sidebar styles, every row kind, tap highlight, swipe actions, edit mode and reorder, iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", width: 190, borderRadius: 16, overflow: "hidden", background: "#fff", color: "#000", font: "400 13px Inter, sans-serif", textAlign: "left" }}>
        {["Wi-Fi", "Bluetooth", "Volume"].map((t, i) => (
          <span key={t} style={{ padding: "9px 12px", borderTop: i ? "1px solid rgba(60,60,67,.12)" : undefined }}>
            {t}
          </span>
        ))}
      </span>
    ),
  },
  {
    href: "/demo/input",
    title: "Text input",
    description: "TextField, SecureField, a growing multiline field and TextEditor on real HTML inputs: UIKit's caret and its blink, selection handles, the text-edit menu, the Input tab's Clear, iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", gap: 8, width: 170, padding: 12, borderRadius: 16, background: "#fff", color: "#000", font: "400 13px Inter, sans-serif", textAlign: "left" }}>
        <span>
          Ada Lovelace
          <span style={{ display: "inline-block", width: 1.5, height: 16, marginLeft: 1, verticalAlign: "text-bottom", background: "rgb(66,107,242)" }} />
        </span>
        <span style={{ height: 1, background: "rgba(60,60,67,.12)" }} />
        <span style={{ color: "rgba(60,60,67,.3)" }}>Email</span>
      </span>
    ),
  },
  {
    href: "/demo/controls",
    title: "Small controls",
    description: "Stepper, ProgressView, Gauge, Link and the plain Button, alone and in real List rows: press and hold, the spinner's steps, every size and tint, iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", gap: 10, width: 170, padding: 12, borderRadius: 16, background: "#fff", color: "#000", font: "400 13px Inter, sans-serif", textAlign: "left" }}>
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          Quantity
          <span style={{ display: "flex", width: 72, height: 24, borderRadius: 12, background: "rgba(60,60,67,.086)", alignItems: "center", textAlign: "center" }}>
            <span style={{ flex: 1 }}>−</span>
            <span style={{ width: 1, height: 16, background: "rgba(60,60,67,.3)" }} />
            <span style={{ flex: 1 }}>+</span>
          </span>
        </span>
        <span style={{ height: 4, borderRadius: 2, background: "linear-gradient(to right, rgb(0,136,255) 40%, rgba(120,120,128,.2) 40%)" }} />
      </span>
    ),
  },
  {
    href: "/demo/pickers",
    title: "Pickers",
    description: "DatePicker's compact pills, calendar and wheels, ColorPicker's grid, spectrum and sliders with Display P3, and the segmented, menu and navigation-link pickers, in GlassDemo's own Pickers tab: real finger physics on every frame, locales through Intl, iPhone, iPad and Duo.",
    background: PREVIEW_BACKGROUNDS.warm,
    preview: (
      <span style={{ display: "grid", gap: 8, width: 170, padding: 12, borderRadius: 16, background: "#fff", color: "#000", font: "400 13px Inter, sans-serif" }}>
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          Date
          <span style={{ padding: "4px 8px", borderRadius: 12, background: "rgba(118,118,128,.12)" }}>Nov 12</span>
        </span>
        <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          Color
          <span style={{ width: 20, height: 20, borderRadius: 10, boxSizing: "border-box", border: "3px solid #fff", outline: "2px solid #ff3b30", background: "rgb(0,136,255)" }} />
        </span>
      </span>
    ),
  },
  {
    href: "/demo/containers",
    title: "Containers",
    description: "GlassEffectContainer playgrounds: drag shapes until they merge, morph a button into a toolbar, unions, transitions and interactive glass.",
    background: PREVIEW_BACKGROUNDS.cool,
    preview: (
      <GlassEffectContainer spacing={30} animation={null} style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <GlassEffect shape={{ type: "circle" }} width={64} height={64}>
          <Heart {...ICON} />
        </GlassEffect>
        <GlassEffect shape={{ type: "circle" }} width={44} height={44}>
          <Star {...ICON} />
        </GlassEffect>
        <GlassEffect width={96} height={48} />
      </GlassEffectContainer>
    ),
  },
  {
    href: "/demo/glass",
    title: "Glass",
    description: "Plain glass shapes you can drag and resize: capsules, circles and rounded rectangles, regular or clear, tinted, light or dark.",
    background: PREVIEW_BACKGROUNDS.bars,
    preview: <GlassEffect glass={{ variant: "clear" }} shape={{ type: "rect", cornerRadius: 30 }} width={150} height={110} />,
  },
  {
    href: "/tabbar",
    title: "Tab bar",
    description: "TabView with its Liquid Glass tab bar: tap and drag the selection, minimise on scroll, search tab, and the iPad top bar and sidebar.",
    background: PREVIEW_BACKGROUNDS.type,
    preview: (
      <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "center", width: "100%", height: "100%", paddingBottom: 18 }}>
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            padding: "12px 18px",
            fontSize: 30,
            fontWeight: 700,
            lineHeight: 1.15,
            letterSpacing: "-0.02em",
            color: "#bf5af2",
          }}
        >
          <span style={{ color: "#ff375f" }}>Home</span> <span style={{ color: "#0a84ff" }}>Library</span> Radio <span style={{ color: "#30d158" }}>Search</span>{" "}
          <span style={{ color: "#ff9f0a" }}>Favorites</span> <span style={{ color: "#64d2ff" }}>Inbox</span> Music <span style={{ color: "#ff375f" }}>Photos</span>{" "}
          <span style={{ color: "#0a84ff" }}>Settings</span> <span style={{ color: "#30d158" }}>Home</span> Library
        </div>
        <GlassEffect width={240} height={56}>
          <span style={{ display: "flex", gap: 30 }}>
            <House {...ICON} color="#0a84ff" />
            <Library {...ICON} />
            <Radio {...ICON} />
            <Search {...ICON} />
          </span>
        </GlassEffect>
      </div>
    ),
  },
];

const TABBAR_PRESETS = [
  { href: "/tabbar", label: "iPhone" },
  { href: "/tabbar?scheme=dark&badges=1:3,2:New&search=1", label: "iPhone, dark, badges, search" },
  { href: "/tabbar?accessory=1&minimize=onScrollDown", label: "iPhone, accessory, minimise on scroll" },
  { href: "/tabbar?idiom=pad&style=sidebarAdaptable", label: "iPad, sidebar adaptable" },
  { href: "/tabbar?idiom=pad&style=sidebarAdaptable&scheme=dark&tabs=6&sections=1", label: "iPad, dark, sections" },
];

const FIXTURES = [
  { href: "/glass", label: "Regular pill" },
  { href: "/glass?variant=clear", label: "Clear pill" },
  { href: "/glass?shape=circle&x=161&y=400&w=80&h=80", label: "Circle" },
];

/** The index: a card per demo, each with live glass, then tab bar presets and the test fixtures. */
export function Home() {
  return (
    <GlassProvider>
      <main className="demo" data-scheme="light" style={{ padding: "56px 24px 64px" }}>
        <Backdrop id="aurora" scheme="light" scrolls />
        <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 28 }}>
          <header className="demo-title" style={{ padding: "20px 24px" }}>
            <h1 style={{ fontSize: 32 }}>Liquid Glass</h1>
            <p style={{ fontSize: 15, maxWidth: 640 }}>
              Apple&apos;s iOS 27 Liquid Glass, rebuilt for Chrome: refraction, frost, tint and press physics measured against the simulator. Pick a demo and try it.
            </p>
          </header>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 20 }}>
            {DEMOS.map((demo) => (
              <Link
                key={demo.href}
                href={demo.href}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  borderRadius: 20,
                  overflow: "hidden",
                  background: "var(--demo-panel)",
                  color: "inherit",
                  textDecoration: "none",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 180, background: demo.background }}>{demo.preview}</div>
                <div style={{ display: "grid", gap: 6, padding: "16px 18px 18px" }}>
                  <h2 style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 18, fontWeight: 700 }}>
                    {demo.title}
                    <ArrowUpRight size={18} strokeWidth={2} />
                  </h2>
                  <p style={{ color: "var(--demo-muted)", lineHeight: 1.45 }}>{demo.description}</p>
                </div>
              </Link>
            ))}
          </div>
          <section className="demo-title" style={{ display: "grid", gap: 10, padding: "18px 22px" }}>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Tab bar presets</h2>
            <LinkRow links={TABBAR_PRESETS} />
            <h2 style={{ fontSize: 13, fontWeight: 600, color: "var(--demo-muted)", marginTop: 8 }}>Test fixtures</h2>
            <LinkRow links={FIXTURES} small />
          </section>
        </div>
      </main>
    </GlassProvider>
  );
}

function LinkRow({ links, small = false }: { links: { href: string; label: string }[]; small?: boolean }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          style={{
            borderRadius: 999,
            background: "var(--demo-chip)",
            color: "inherit",
            fontSize: small ? 12 : 13,
            fontWeight: 500,
            padding: small ? "4px 10px" : "6px 12px",
            textDecoration: "none",
          }}
        >
          {link.label}
        </Link>
      ))}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { GlassEffect } from "../internal/primitive";
import type { TabItem } from "./TabView";

/**
 * iPhone's More tab (UIMoreNavigationController, iOS 27.2): the tabs past the
 * fourth as a plain list under a "More" title; a row pushes its tab, with a
 * glass back button. Measured on the iPhone 18 Pro (402 pt, frames/tabfix/more):
 * title 17 pt semibold centred, baseline 90; rows 50.5 pt from y 116.3, a
 * 1 pt separator above each and below the last (inset 54 pt left, 16 right);
 * icons 24 pt in the accent at x 15, titles 17 pt at x 55, a tertiary
 * chevron 16 pt from the right; the back button a 44 pt glass circle at (16, 62).
 */
export const MORE = {
  titleBaseline: 90,
  titleSize: 17,
  firstRow: 116.33,
  rowHeight: 50.5,
  separatorInset: 54,
  separatorTrailing: 16,
  iconX: 15,
  iconSize: 24,
  titleX: 55,
  rowTitleSize: 17,
  /** Baseline below the row's top. */
  rowBaseline: 31.33,
  chevronRight: 21,
  back: { x: 16, y: 62, size: 44 },
  light: { background: "#fff", text: "#000", separator: "#E8E8E8", chevron: "rgb(197, 197, 199)", accent: "rgb(0, 136, 255)" },
  dark: { background: "#000", text: "#fff", separator: "#2A2A2C", chevron: "rgb(70, 70, 73)", accent: "rgb(0, 145, 255)" },
};

/** Inter's ascender (UIKit's baseline sits one ascender below a label's top). */
const ASCENT = 0.96875;

export function MoreList({ tabs, scheme, shift = 0, onPick }: { tabs: TabItem[]; scheme: "light" | "dark"; shift?: number; onPick: (value: string | number) => void }) {
  const c = MORE[scheme];
  const m = { ...MORE, titleBaseline: MORE.titleBaseline + shift, firstRow: MORE.firstRow + shift };
  return (
    <div className="tab-more" style={{ position: "absolute", inset: 0, background: c.background, color: c.text, fontFamily: "var(--glass-font, Inter, system-ui, sans-serif)" }}>
      <div
        style={{ position: "absolute", left: 0, right: 0, top: m.titleBaseline - m.titleSize * ASCENT, textAlign: "center", fontSize: m.titleSize, fontWeight: 600, lineHeight: "normal" }}
      >
        More
      </div>
      {tabs.map((tab, i) => {
        const top = m.firstRow + m.rowHeight * i;
        return (
          <button
            key={String(tab.value)}
            type="button"
            className="tab-more__row"
            aria-label={tab.title}
            onClick={() => onPick(tab.value)}
            style={{ position: "absolute", left: 0, right: 0, top, height: m.rowHeight, padding: 0, border: 0, background: "none", color: "inherit", font: "inherit", textAlign: "left" }}
          >
            <span style={{ position: "absolute", left: m.separatorInset, right: m.separatorTrailing, top: 0, height: 1, background: c.separator }} />
            <span style={{ position: "absolute", left: m.iconX, top: (m.rowHeight - m.iconSize) / 2, width: m.iconSize, height: m.iconSize, color: c.accent, display: "block" }}>
              {tab.icon as ReactNode}
            </span>
            <span style={{ position: "absolute", left: m.titleX, top: m.rowBaseline - m.rowTitleSize * ASCENT, fontSize: m.rowTitleSize, lineHeight: "normal", whiteSpace: "nowrap" }}>{tab.title}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width={16}
              height={16}
              style={{ position: "absolute", right: m.chevronRight - 4, top: (m.rowHeight - 16) / 2 }}
              fill="none"
              stroke={c.chevron}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        );
      })}
      <span style={{ position: "absolute", left: m.separatorInset, right: m.separatorTrailing, top: m.firstRow + m.rowHeight * tabs.length, height: 1, background: c.separator }} />
    </div>
  );
}

/** A tab pushed from More: its content, and the navigation bar's glass back button. */
export function MorePushed({ children, scheme, shift = 0, onBack }: { children: ReactNode; scheme: "light" | "dark"; shift?: number; onBack: () => void }) {
  const b = { ...MORE.back, y: MORE.back.y + shift };
  return (
    <>
      {children}
      <button type="button" aria-label="More"
        // On release near it (iOS 27.2, judged on screen, tools/stretch/phone2.py: 50 pt from its center below it, 36 beside it): the pressed glass captures the pointer, so a click comes wherever it lifts.
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          if (event.detail === 0 || (event.clientX >= box.left - 14 && event.clientX <= box.right + 14 && event.clientY >= box.top - 28 && event.clientY <= box.bottom + 28)) onBack();
        }}
        style={{ position: "absolute", left: b.x, top: b.y, width: b.size, height: b.size, padding: 0, border: 0, background: "none", borderRadius: b.size / 2 }}>
        <GlassEffect glass={{ interactive: true }} shape={{ type: "circle" }} width={b.size} height={b.size} style={{ position: "absolute", left: 0, top: 0 }}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width={24} height={24} style={{ position: "absolute", left: 10, top: 10 }} fill="none" stroke={scheme === "dark" ? "#fff" : "#000"} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </GlassEffect>
      </button>
    </>
  );
}

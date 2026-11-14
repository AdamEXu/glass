"use client";

import { createContext, type ReactNode, useContext } from "react";

// Default glyph geometry is Lucide's (ISC License, Copyright (c) Lucide Icons and Contributors).

export type TabViewIcons = {
  sidebar: ReactNode;
  hideSidebar: ReactNode;
  chevronLeft: ReactNode;
  chevronRight: ReactNode;
  chevronDown: ReactNode;
  done: ReactNode;
  lock: ReactNode;
};

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const DEFAULT_ICONS: TabViewIcons = {
  sidebar: (
    <g {...stroke}>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
    </g>
  ),
  hideSidebar: (
    <g {...stroke}>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M9 3v18" />
      <path d="m16 15-3-3 3-3" />
    </g>
  ),
  chevronLeft: <path d="m15 18-6-6 6-6" {...stroke} />,
  chevronRight: <path d="m9 18 6-6-6-6" {...stroke} />,
  chevronDown: <path d="m6 9 6 6 6-6" {...stroke} />,
  done: <path d="M20 6 9 17l-5-5" {...stroke} />,
  lock: (
    <g {...stroke}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </g>
  ),
};

export const TabIconsContext = createContext<TabViewIcons>(DEFAULT_ICONS);

/** A 24-unit icon drawn `size` pt across, centred on (`cx`, `cy`) of the enclosing SVG. */
function Glyph({ name, cx, cy, size }: { name: keyof TabViewIcons; cx: number; cy: number; size: number }) {
  const icon = useContext(TabIconsContext)[name];
  return (
    <svg x={cx - size / 2} y={cy - size / 2} width={size} height={size} viewBox="0 0 24 24" overflow="visible">
      {icon}
    </svg>
  );
}

export function SidebarGlyph() {
  return <Glyph name="sidebar" cx={11.8} cy={9.2} size={19.2} />;
}

export function HideSidebarGlyph() {
  return <Glyph name="hideSidebar" cx={15.1} cy={11.95} size={24} />;
}

export function ChevronGlyph({ direction }: { direction: "right" | "left" | "down" }) {
  if (direction === "down") return <Glyph name="chevronDown" cx={7} cy={5.25} size={22} />;
  return <Glyph name={direction === "left" ? "chevronLeft" : "chevronRight"} cx={direction === "left" ? 6 : 6.5} cy={9} size={26} />;
}

export function DoneGlyph() {
  return <Glyph name="done" cx={0} cy={0} size={24} />;
}

export function LockGlyph() {
  return <Glyph name="lock" cx={0} cy={0} size={15} />;
}

/** A 26 pt box: a filled disc with Lucide's check, or a ring. */
export function CheckGlyph({ checked, tint, off, mark = "#fff" }: { checked: boolean; tint: string; off: string; mark?: string }) {
  return checked ? (
    <g>
      <circle cx={13} cy={13} r={10.75} fill={tint} />
      <path d="m17 10-5.5 5.5L9 13" fill="none" stroke={mark} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ) : (
    <circle cx={13} cy={13} r={10} fill="none" stroke={off} strokeWidth={1.5} />
  );
}

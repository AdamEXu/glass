import type { ReactNode } from "react";

// Glyph geometry is Lucide's (ISC License, Copyright (c) Lucide Icons and Contributors).

function Glyph({ size = 24, strokeWidth = 2, color, children }: { size?: number; strokeWidth?: number; color?: string; children: ReactNode }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? "currentColor"} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

type GlyphProps = { size?: number; strokeWidth?: number; color?: string };

export const ChevronLeftGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="m15 18-6-6 6-6" />
  </Glyph>
);

export const EllipsisGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
    <circle cx="5" cy="12" r="1" />
  </Glyph>
);

export const SearchGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="m21 21-4.34-4.34" />
    <circle cx="11" cy="11" r="8" />
  </Glyph>
);

export const CloseGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Glyph>
);

export const CheckGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Glyph>
);

export const TrashGlyph = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Glyph>
);

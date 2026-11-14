/** `Button(role: .close)`'s and `.confirm`'s glyphs. The system draws these from the role, whatever the app's icon set: drawn to its outlines (tools/sheet/side.py). */
export function CloseGlyph({ size = 24 }: { size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" aria-hidden="true">
      <path d="M4.4 4 19.6 20M19.6 4 4.4 20" />
    </svg>
  );
}

export function ConfirmGlyph({ size = 24 }: { size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.2 13 9.4 20.4 20.8 3.4" />
    </svg>
  );
}

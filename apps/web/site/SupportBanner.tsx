import { Info } from "lucide-react";
import NextLink from "next/link";

export function SupportBanner() {
  return (
    <div className="support-banner" role="note">
      <Info size={16} strokeWidth={2} aria-hidden="true" />
      <p>
        This browser cannot draw the glass. It renders in Chromium browsers (Chrome, Edge, Arc, Brave) and Electron.{" "}
        <NextLink href="/#support">Why</NextLink>
      </p>
    </div>
  );
}

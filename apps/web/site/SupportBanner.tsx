import { Info } from "lucide-react";
import NextLink from "next/link";

export function SupportBanner() {
  return (
    <div className="support-banner" role="note">
      <Info size={16} strokeWidth={2} aria-hidden="true" />
      <p>
        This browser is not supported. The glass needs a Chromium browser (Chrome, Edge, Arc, Brave, Opera, Android Chrome) or Electron.{" "}
        <NextLink href="/#support">Why</NextLink>
      </p>
    </div>
  );
}

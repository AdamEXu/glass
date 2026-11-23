import NextLink from "next/link";
import { GITHUB_URL, NPM_URL, VERSION } from "./config";
import { LogoMark } from "./Logo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer__grid">
        <div className="footer__brand">
          <NextLink href="/" className="footer__logo">
            <LogoMark size={20} />
            <span>glass</span>
          </NextLink>
          <p>Liquid Glass for React, for Chromium and Electron. v{VERSION}.</p>
        </div>
        <nav className="footer__links" aria-label="Footer">
          <NextLink href="/docs">Docs</NextLink>
          <NextLink href="/playground">Playground</NextLink>
          <a href={GITHUB_URL}>GitHub</a>
          <a href={NPM_URL}>npm</a>
        </nav>
        <p className="footer__legal">
          MIT licensed, except Inter (<a href="/fonts/OFL.txt">SIL OFL 1.1</a>) and the built-in glyphs (<a href={`${GITHUB_URL}/blob/main/packages/glass/LICENSE`}>details</a>). An independent project, not affiliated with or endorsed by Apple. Liquid Glass is a trademark of Apple Inc.
        </p>
      </div>
    </footer>
  );
}

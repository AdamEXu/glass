import type { Metadata } from "next";
import { Footer } from "@/site/Footer";
import { Nav } from "@/site/Nav";
import { PixelSnap } from "@/site/ui/PixelSnap";
import { SupportBanner } from "@/site/SupportBanner";
import { SITE_URL } from "@/site/config";
import { SiteTheme } from "@/site/theme";
import { THEME_SCRIPT } from "@/site/theme-script";
import "./site.css";

const description = "Liquid Glass for React. Real refraction, fitted to measurements of iOS, for Chromium browsers and Electron.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Glass for React", template: "%s · @adamexu/glass" },
  description,
  applicationName: "@adamexu/glass",
  openGraph: { type: "website", title: "Glass for React", description, siteName: "@adamexu/glass", url: "/" },
  twitter: { card: "summary_large_image", title: "Glass for React", description },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
      />
      <SiteTheme>
        <div className="site">
          <SupportBanner />
          <Nav />
          {children}
          <Footer />
          <PixelSnap />
        </div>
      </SiteTheme>
    </>
  );
}

import type { Metadata, Viewport } from "next";
import "@adamexu/glass/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "@adamexu/glass",
  description: "Liquid Glass for React in Chromium browsers.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

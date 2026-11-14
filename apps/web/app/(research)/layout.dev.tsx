import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import "@/glass/glass.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Glass Demo",
  description: "Web counterpart to the SwiftUI Glass Demo app",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Research's root layout puts the Geist variables on <html>. Here apps/web owns <html>, which also sets
// --font-inter (segmented.css and slider.css read it first), so both are set back to what research has.
const fonts = `html:root { --font-geist-sans: ${geistSans.style.fontFamily}; --font-geist-mono: ${geistMono.style.fontFamily}; --font-inter: initial; }`;

export default function ResearchLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{fonts}</style>
      {children}
    </>
  );
}

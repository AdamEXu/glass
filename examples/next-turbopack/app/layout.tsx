import "@adamexu/glass/styles.css";
import { GlassProvider } from "@adamexu/glass";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Glass on Next (turbopack)", icons: { icon: "data:," } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <GlassProvider>{children}</GlassProvider>
      </body>
    </html>
  );
}

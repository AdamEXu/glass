import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const alt = "@adamexu/glass: Liquid Glass for React";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const bold = await readFile(join(process.cwd(), "public/fonts/Inter-Bold.ttf"));
  const medium = await readFile(join(process.cwd(), "public/fonts/Inter-Medium.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#f3f2ee", color: "#121211", fontFamily: "Inter" }}>
        <div style={{ position: "absolute", right: 70, top: 0, width: 110, height: 380, background: "#2b55ff" }} />
        <div style={{ position: "absolute", right: -40, bottom: -60, width: 400, height: 400, borderRadius: 200, background: "#ff5a1f" }} />
        <div style={{ position: "absolute", right: 0, top: 60, width: 250, height: 200, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} style={{ height: 7, background: "#121211" }} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", padding: "64px 72px", width: "100%" }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: "#4f4e4a" }}>@adamexu/glass</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 34, fontSize: 132, fontWeight: 700, letterSpacing: -7, lineHeight: 0.9 }}>
            <span>Read it</span>
            <span style={{ paddingLeft: 80 }}>through</span>
            <span>the glass.</span>
          </div>
          <div style={{ display: "flex", marginTop: "auto", fontSize: 28, fontWeight: 500, color: "#4f4e4a" }}>Liquid Glass for React, in Chromium and Electron</div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 360,
            top: 236,
            width: 300,
            height: 118,
            borderRadius: 59,
            background: "rgba(255,255,255,0.55)",
            border: "1.5px solid rgba(255,255,255,0.9)",
            boxShadow: "0 18px 40px rgba(0,0,0,0.12)",
          }}
        />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: bold, weight: 700, style: "normal" },
        { name: "Inter", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}

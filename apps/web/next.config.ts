import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: "export",
  distDir: process.env.SITE_DIST_DIR || undefined,
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  // Research's harness pages (*.dev.tsx) exist only under `next dev`.
  pageExtensions: dev ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
};

export default nextConfig;

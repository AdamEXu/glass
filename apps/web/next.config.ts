import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: "export",
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  // The parity lab (app/lab, *.dev.tsx) exists only under `next dev`.
  pageExtensions: dev ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
};

export default nextConfig;

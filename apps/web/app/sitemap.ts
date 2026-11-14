import type { MetadataRoute } from "next";
import { SITE_URL } from "@/site/config";
import { COMPONENT_DOCS } from "@/site/docs/nav";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/docs", "/docs/swiftui", "/playground", ...COMPONENT_DOCS.map(({ slug }) => `/docs/${slug}`)];
  return paths.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}`, changeFrequency: "weekly", priority: path === "/" ? 1 : 0.7 }));
}

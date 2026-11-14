import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocPager } from "@/site/docs/DocPager";
import { COMPONENT_DOCS } from "@/site/docs/nav";
import { PAGES } from "@/site/docs/pages";

export const dynamicParams = false;

export function generateStaticParams() {
  return COMPONENT_DOCS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = COMPONENT_DOCS.find((item) => item.slug === slug);
  return doc ? { title: doc.title, description: doc.summary, alternates: { canonical: `/docs/${slug}` } } : {};
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const Page = PAGES[slug];
  if (!Page) notFound();
  return (
    <>
      <Page />
      <DocPager slug={slug} />
    </>
  );
}

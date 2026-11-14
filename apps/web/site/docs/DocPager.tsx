import { ArrowLeft, ArrowRight } from "lucide-react";
import NextLink from "next/link";
import { ALL_DOCS, docHref } from "./nav";

export function DocPager({ slug }: { slug: string }) {
  const pages = ALL_DOCS.filter((item) => !item.soon);
  const at = pages.findIndex((item) => item.slug === slug);
  const prev = pages[at - 1];
  const next = pages[at + 1];
  return (
    <nav className="pager" aria-label="Pages">
      {prev ? (
        <NextLink href={docHref(prev.slug)} className="pager__link">
          <span className="mono">
            <ArrowLeft size={14} /> Previous
          </span>
          {prev.title}
        </NextLink>
      ) : (
        <span />
      )}
      {next ? (
        <NextLink href={docHref(next.slug)} className="pager__link pager__link--next">
          <span className="mono">
            Next <ArrowRight size={14} />
          </span>
          {next.title}
        </NextLink>
      ) : null}
    </nav>
  );
}

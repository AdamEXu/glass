"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { DOCS, docHref } from "./nav";

export function DocsNav() {
  const path = usePathname();
  return (
    <nav className="docs-nav" aria-label="Docs">
      {DOCS.map((group) => (
        <div key={group.title} className="docs-nav__group">
          <p className="docs-nav__title mono">{group.title}</p>
          <ul>
            {group.items.map((item) =>
              item.soon ? (
                <li key={item.slug}>
                  <span className="docs-nav__soon" aria-disabled="true">
                    {item.title}
                    <span className="mono">soon</span>
                  </span>
                </li>
              ) : (
                <li key={item.slug}>
                  <NextLink href={docHref(item.slug)} aria-current={path === docHref(item.slug) ? "page" : undefined}>
                    {item.title}
                  </NextLink>
                </li>
              ),
            )}
          </ul>
        </div>
      ))}
    </nav>
  );
}

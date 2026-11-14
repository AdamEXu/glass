"use client";

import { GlassSurface } from "@adamexu/glass";
import type { ReactNode } from "react";
import { CodeBlock } from "../ui/CodeBlock";

export type PropRow = { name: string; type: string; default?: string; description: ReactNode };

export function PropsTable({ title, rows }: { title?: string; rows: PropRow[] }) {
  return (
    <div className="props">
      {title ? <h3 className="props__title mono">{title}</h3> : null}
      <div className="props__scroll">
        <table>
          <thead>
            <tr>
              <th>Prop</th>
              <th>Type</th>
              <th>Default</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className="mono props__name">{row.name}</td>
                <td className="mono props__type">{row.type}</td>
                <td className="mono props__default">{row.default ?? "-"}</td>
                <td>{row.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Example({ code, children, backdrop = "art", height, align = "center" }: { code: string; children: ReactNode; backdrop?: "art" | "plain" | "stripes"; height?: number; align?: "center" | "start" }) {
  return (
    <div className="example">
      <GlassSurface rigid className={`example__stage example__stage--${backdrop} example__stage--${align}`} style={height ? { minHeight: height } : undefined}>
        {backdrop === "plain" ? null : (
          <div className="example__art" aria-hidden="true">
            <span />
            <span />
          </div>
        )}
        <div className="example__content">{children}</div>
      </GlassSurface>
      <CodeBlock code={code} className="example__code" />
    </div>
  );
}

export function DocHeader({ title, summary, importLine }: { title: string; summary: ReactNode; importLine?: string }) {
  return (
    <header className="doc-header">
      <h1>{title}</h1>
      <p>{summary}</p>
      {importLine ? <CodeBlock code={importLine} className="doc-header__import" /> : null}
    </header>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <aside className="note">{children}</aside>;
}

export function MappingTable({ rows }: { rows: [string, string][] }) {
  return (
    <div className="props__scroll">
      <table className="mapping">
        <thead>
          <tr>
            <th>SwiftUI</th>
            <th>@adamexu/glass</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([swift, web]) => (
            <tr key={swift + web}>
              <td className="mono">{swift}</td>
              <td className="mono">{web}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

"use client";

import { GlassEffect, Menu } from "@adamexu/glass";
import { ArrowUpRight, Monitor, Moon, Sun } from "lucide-react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { GITHUB_URL } from "./config";
import { LogoMark } from "./Logo";
import { type ThemeMode, useTheme } from "./theme";
import { useBoxSize } from "./ui/useBoxSize";

const MODE_ICON = { system: Monitor, light: Sun, dark: Moon } as const;
const MODES: { mode: ThemeMode; title: string }[] = [
  { mode: "system", title: "System" },
  { mode: "light", title: "Light" },
  { mode: "dark", title: "Dark" },
];

export function Nav() {
  const { mode, setMode } = useTheme();
  const path = usePathname();
  const pill = useRef<HTMLDivElement>(null);
  const size = useBoxSize(pill);
  const ModeIcon = MODE_ICON[mode];
  const current = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" : undefined);
  return (
    <header className="nav">
      <div ref={pill} data-snap className="nav__pill">
        {size ? (
          <span className="nav__glass" aria-hidden="true">
            <GlassEffect shape={{ type: "capsule" }} width={size.width} height={size.height} />
          </span>
        ) : null}
        <NextLink href="/" className="nav__brand" aria-label="@adamexu/glass home">
          <LogoMark />
          <span>glass</span>
        </NextLink>
        <nav className="nav__links" aria-label="Site">
          <NextLink href="/docs" aria-current={current("/docs")}>
            Docs
          </NextLink>
          <NextLink href="/playground" aria-current={current("/playground")}>
            Playground
          </NextLink>
          <a href={GITHUB_URL} className="nav__ext">
            GitHub
            <ArrowUpRight size={14} strokeWidth={2.25} aria-hidden="true" />
          </a>
        </nav>
        <Menu
          aria-label={`Theme: ${mode}`}
          buttonStyle="none"
          align="trailing"
          label={
            <span className="nav__icon">
              <ModeIcon size={18} strokeWidth={2} />
            </span>
          }
          items={MODES.map(({ mode: value, title }) => {
            const Icon = MODE_ICON[value];
            return { kind: "button", title, icon: <Icon size={20} />, checkable: true, checked: mode === value, action: () => setMode(value) };
          })}
        />
      </div>
    </header>
  );
}

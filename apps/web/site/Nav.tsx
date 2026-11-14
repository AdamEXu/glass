"use client";

import { Glass, Menu, MenuRadioGroup, MenuRadioItem } from "@adamexu/glass";
import { ArrowUpRight, Monitor, Moon, Sun } from "lucide-react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { GITHUB_URL } from "./config";
import { LogoMark } from "./Logo";
import { type ThemeMode, useTheme } from "./theme";

const MODE_ICON = { system: Monitor, light: Sun, dark: Moon } as const;

export function Nav() {
  const { mode, setMode } = useTheme();
  const path = usePathname();
  const ModeIcon = MODE_ICON[mode];
  const current = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" : undefined);
  return (
    <header className="nav">
      <Glass className="nav__pill" shape="capsule">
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
          aria-label="Theme"
          align="trailing"
          trigger={
            <button type="button" className="nav__icon" aria-label={`Theme: ${mode}`}>
              <ModeIcon size={18} strokeWidth={2} />
            </button>
          }
        >
          <MenuRadioGroup value={mode} onValueChange={(value) => setMode(value as ThemeMode)}>
            <MenuRadioItem value="system" icon={<Monitor size={20} />}>
              System
            </MenuRadioItem>
            <MenuRadioItem value="light" icon={<Sun size={20} />}>
              Light
            </MenuRadioItem>
            <MenuRadioItem value="dark" icon={<Moon size={20} />}>
              Dark
            </MenuRadioItem>
          </MenuRadioGroup>
        </Menu>
      </Glass>
    </header>
  );
}

import { createContext, type KeyboardEvent, useContext } from "react";

export type TabA11y = { tabId: (value: string | number) => string; panelId: (value: string | number) => string; label?: string };

export const TabA11yContext = createContext<TabA11y | null>(null);

export const useTabA11y = () => useContext(TabA11yContext);

const NEXT = new Set(["ArrowRight", "ArrowDown"]);
const PREVIOUS = new Set(["ArrowLeft", "ArrowUp"]);

/** Arrow keys, Home and End move focus along a tablist's tabs and select the one focused. */
export function tablistKeyDown(event: KeyboardEvent<HTMLElement>) {
  const { key } = event;
  if (!NEXT.has(key) && !PREVIOUS.has(key) && key !== "Home" && key !== "End") return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([aria-disabled="true"])')];
  if (!tabs.length) return;
  const at = tabs.indexOf(document.activeElement as HTMLElement);
  const next = key === "Home" ? 0 : key === "End" ? tabs.length - 1 : (Math.max(0, at) + (NEXT.has(key) ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}

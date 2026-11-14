"use client";

import { cloneElement, isValidElement, type ReactElement, type Ref, type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";

/** `open` when given, else its own state from `defaultOpen`; `onOpenChange` hears every change either way. */
export function useOpenState(open: boolean | undefined, defaultOpen: boolean | undefined, onOpenChange: ((open: boolean) => void) | undefined): [boolean, (next: boolean) => void] {
  const [own, setOwn] = useState(!!defaultOpen);
  const value = open ?? own;
  const latest = useRef({ open, value, onOpenChange });
  useLayoutEffect(() => {
    latest.current = { open, value, onOpenChange };
  });
  const set = useCallback((next: boolean) => {
    const { open: given, value: current, onOpenChange: changed } = latest.current;
    if (next === current) return;
    if (given === undefined) setOwn(next);
    changed?.(next);
  }, []);
  return [value, set];
}

export type Anchor = RefObject<HTMLElement | null> | { x: number; y: number; width: number; height: number };

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

/** A trigger element, cloned to open on click and to say what it opens. Its ref is `ref` too, so it can be the anchor. */
export function useTrigger(trigger: ReactElement | undefined, options: { open: boolean; onOpen: () => void; popup: "dialog" | "menu" | "listbox"; controls?: string }) {
  const ref = useRef<HTMLElement | null>(null);
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const own = (trigger && isValidElement(trigger) ? (trigger.props as { ref?: Ref<HTMLElement>; onClick?: (event: MouseEvent) => void }) : null) ?? null;
  const merged = useCallback(
    (el: HTMLElement | null) => {
      ref.current = el;
      setRef(own?.ref, el);
    },
    [own?.ref],
  );
  if (!trigger || !isValidElement(trigger)) return { node: trigger ?? null, ref };
  const node = cloneElement(trigger as ReactElement<Record<string, unknown>>, {
    ref: merged,
    "aria-haspopup": options.popup,
    "aria-expanded": options.open,
    "aria-controls": options.open ? options.controls : undefined,
    onClick: (event: MouseEvent) => {
      own?.onClick?.(event);
      if (!event.defaultPrevented) latest.current.onOpen();
    },
  });
  return { node, ref };
}

/**
 * An element's box in the viewport as laid out at rest: glass buttons swell and lean under a finger, so their resting box
 * is the one to point at.
 */
export function restingRect(el: HTMLElement): DOMRect {
  return (el.closest(".glass-button") ?? el).getBoundingClientRect();
}

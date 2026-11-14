"use client";

import { type AnchorHTMLAttributes, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type Ref, useRef } from "react";
import { useGlassSettings } from "../internal/settings";
import { CONTROL_COLORS } from "./metrics";

export type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  tint?: string;
  /** The label at a quarter of its colour; the anchor loses its href. */
  disabled?: boolean;
  /** Runs before the browser follows the link: return true when you've handled it, and it doesn't. */
  onOpen?: (href: string) => boolean | void;
  ref?: Ref<HTMLAnchorElement>;
  children?: ReactNode;
};

/** The click handling a link's row shares with Link: run onOpen, and keep the browser from following when it was handled. */
export function openLinkClick(event: MouseEvent, { href, disabled, onOpen }: { href: string; disabled?: boolean; onOpen?: LinkProps["onOpen"] }) {
  if (disabled) {
    event.preventDefault();
    return;
  }
  if (event.defaultPrevented) return;
  if (onOpen?.(href) === true) event.preventDefault();
}

/** iOS's Link alone: a real anchor in the accent colour that dims a moment after a press and fades back from release. */
export function Link({ href, tint, disabled = false, onOpen, className, style, children, ref, onClick, onPointerDown, onPointerUp, onPointerCancel, onPointerLeave, ...rest }: LinkProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const own = useRef<HTMLAnchorElement | null>(null);
  const press = (on: boolean) => {
    const el = own.current;
    if (!el || disabled) return;
    if (on) el.dataset.pressed = "";
    else delete el.dataset.pressed;
  };
  const setRef = (el: HTMLAnchorElement | null) => {
    own.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };
  const released = (handler?: (event: PointerEvent<HTMLAnchorElement>) => void) => (event: PointerEvent<HTMLAnchorElement>) => {
    handler?.(event);
    press(false);
  };
  return (
    <a
      draggable={false}
      {...rest}
      ref={setRef}
      className={`glass-link${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      href={disabled ? undefined : href}
      role={disabled ? "link" : rest.role}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        onClick?.(event);
        openLinkClick(event, { href, disabled, onOpen });
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (event.button === 0) press(true);
      }}
      onPointerUp={released(onPointerUp)}
      onPointerCancel={released(onPointerCancel)}
      onPointerLeave={released(onPointerLeave)}
      style={{ color: disabled ? colors.linkDisabled : (tint ?? colors.accent), ["--glass-link-pressed" as string]: scheme === "light" ? 0.2 : 0.4, ...(style as CSSProperties) }}
    >
      {children}
    </a>
  );
}

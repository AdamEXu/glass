"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { Glass, GlassShape } from "./primitive";
import type { GlassTransition } from "../motion/motion";

/** What a member (a GlassEffect inside a GlassEffectContainer) tells its container. */
export type MemberSpec = {
  shape: GlassShape;
  width: number;
  height: number;
  glass: Glass;
  union?: string;
  transition: GlassTransition;
  /** The member's own box (its laid-out frame), and its content and press highlight, which the container moves. */
  element: HTMLElement;
  content: HTMLElement | null;
  highlight: HTMLElement | null;
  /** Kept to draw the member's content while it animates out after leaving the page. */
  children: ReactNode;
};

export type ContainerApi = {
  /** Add or update a member; the returned cleanup animates it out once it leaves the page. */
  register: (id: string, spec: MemberSpec) => () => void;
  /** `.interactive()` glass pressed or released. */
  press: (id: string, down: boolean) => void;
  /** The finger on pressed glass has moved, to this point on screen (px): it leans after it once it's off the glass. */
  lean: (id: string, clientX: number, clientY: number) => void;
};

export const ContainerContext = createContext<ContainerApi | null>(null);

/** The container a GlassEffect is in, if any. */
export const useGlassContainer = () => useContext(ContainerContext);

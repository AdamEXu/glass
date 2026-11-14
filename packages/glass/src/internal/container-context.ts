"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { Glass, GlassShape } from "./primitive";
import type { GlassTransition } from "../motion/motion";

export type MemberSpec = {
  shape: GlassShape;
  width: number;
  height: number;
  glass: Glass;
  union?: string;
  transition: GlassTransition;
  element: HTMLElement;
  content: HTMLElement | null;
  highlight: HTMLElement | null;
  /** Kept to draw the member's content while it animates out after leaving the page. */
  children: ReactNode;
};

export type ContainerApi = {
  register: (id: string, spec: MemberSpec) => () => void;
  press: (id: string, down: boolean) => void;
  /** Client coordinates of the finger on pressed glass; the glass leans after it once it's off the glass. */
  lean: (id: string, clientX: number, clientY: number) => void;
};

export const ContainerContext = createContext<ContainerApi | null>(null);

export const useGlassContainer = () => useContext(ContainerContext);

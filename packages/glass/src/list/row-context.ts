"use client";

import { createContext, useContext } from "react";

/**
 * What a list row offers what's in it: a control claims the touches that start on it (the row then neither presses nor swipes),
 * and a gauge hands over the label its separator lines up with.
 */
export type ListRowApi = { claim: () => void; separatorAnchor: (el: HTMLElement | null) => void };

export const ListRowContext = createContext<ListRowApi | null>(null);

export const useListRow = () => useContext(ListRowContext);

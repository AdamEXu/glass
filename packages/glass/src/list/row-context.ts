"use client";

import { createContext, useContext } from "react";

/** A control inside a list row claims the touches that start on it: the row then neither presses nor swipes. */
export type ListRowApi = { claim: () => void };

export const ListRowContext = createContext<ListRowApi | null>(null);

export const useListRow = () => useContext(ListRowContext);

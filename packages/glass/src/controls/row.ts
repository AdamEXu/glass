"use client";

import { createContext } from "react";

/** True inside a scrolling list row: a stepper's press then shows late and a vertical drag before it scrolls. */
export const InListRow = createContext(false);

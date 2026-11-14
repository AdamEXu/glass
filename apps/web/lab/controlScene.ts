"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function useScene<Scene>(hook: string): [Scene, number] {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w[hook] = (next: Scene) => {
      setScene(next);
      setVersion((v) => v + 1);
    };
    return () => void delete w[hook];
  }, [hook]);
  return [scene, version];
}

export function log(name: string, entry: unknown[]) {
  const w = window as unknown as Record<string, unknown[]>;
  (w[name] ??= []).push(entry);
}

export function flatBackdrop(backdrop: string): string | null {
  if (backdrop.startsWith("#")) return backdrop;
  if (!backdrop.startsWith("p3#")) return null;
  const level = (at: number) => (parseInt(backdrop.slice(at, at + 2), 16) / 255).toFixed(5);
  return `color(display-p3 ${level(3)} ${level(5)} ${level(7)})`;
}

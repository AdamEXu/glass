import { afterEach, describe, expect, it } from "vitest";
import { bakeEnabled, now, resetTestingHooks, setTestingHooks, warmupEnabled } from "../src/internal/testing";

afterEach(resetTestingHooks);

describe("testing hooks", () => {
  it("default to the real clock with warm-up and bakes on", () => {
    expect(Math.abs(now() - performance.now())).toBeLessThan(50);
    expect(warmupEnabled()).toBe(true);
    expect(bakeEnabled()).toBe(true);
  });

  it("take an injected clock and switches", () => {
    setTestingHooks({ now: () => 1234, warmup: false, bake: false });
    expect(now()).toBe(1234);
    expect(warmupEnabled()).toBe(false);
    expect(bakeEnabled()).toBe(false);
  });
});

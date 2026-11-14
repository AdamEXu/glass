type TestingHooks = {
  now: (() => number) | null;
  warmup: boolean;
  bake: boolean;
};

const hooks: TestingHooks = { now: null, warmup: true, bake: true };

export function setTestingHooks(next: Partial<TestingHooks>) {
  Object.assign(hooks, next);
}

export function resetTestingHooks() {
  Object.assign(hooks, { now: null, warmup: true, bake: true });
}

export const now = () => hooks.now?.() ?? performance.now();
export const warmupEnabled = () => hooks.warmup;
export const bakeEnabled = () => hooks.bake;

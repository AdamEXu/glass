type TestingHooks = {
  now: (() => number) | null;
  warmup: boolean;
  bake: boolean;
  supported: boolean | null;
};

const DEFAULTS: TestingHooks = { now: null, warmup: true, bake: true, supported: null };

const hooks: TestingHooks = { ...DEFAULTS };

export function setTestingHooks(next: Partial<TestingHooks>) {
  Object.assign(hooks, next);
}

export function resetTestingHooks() {
  Object.assign(hooks, DEFAULTS);
}

export const now = () => hooks.now?.() ?? performance.now();
export const warmupEnabled = () => hooks.warmup;
export const bakeEnabled = () => hooks.bake;
export const supportedOverride = () => hooks.supported;

import { beforeEach, describe, expect, it } from 'vitest';
import {
  isUpdateReady,
  resetUpdateStateForTests,
  subscribeUpdateReady,
  watchForUpdates,
  type SwContainer,
} from '../../src/services/appUpdate.js';

function fakeSw(controller: unknown): SwContainer & { fire: () => void } {
  const handlers: (() => void)[] = [];
  return {
    controller,
    addEventListener: (_type, l) => handlers.push(l),
    fire: () => {
      for (const h of handlers) h();
    },
  };
}

describe('watchForUpdates', () => {
  beforeEach(() => {
    resetUpdateStateForTests();
  });

  it('flags an update when a new worker replaces the running one', () => {
    const sw = fakeSw({});
    let notified = 0;
    subscribeUpdateReady(() => notified++);
    watchForUpdates(sw);
    expect(isUpdateReady()).toBe(false);
    sw.fire();
    expect(isUpdateReady()).toBe(true);
    expect(notified).toBe(1);
  });

  it('stays quiet on first install (no worker was running)', () => {
    const sw = fakeSw(null);
    watchForUpdates(sw);
    sw.fire();
    expect(isUpdateReady()).toBe(false);
  });

  it('flags the deploy after the first install in the same session', () => {
    const sw = fakeSw(null);
    watchForUpdates(sw);
    sw.fire(); // first install claims the page
    sw.fire(); // a later deploy replaces it
    expect(isUpdateReady()).toBe(true);
  });
});

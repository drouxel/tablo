import { afterEach, describe, expect, it, vi } from 'vitest';
import { vibrateLightly } from './haptic.helper';

describe('vibrateLightly', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('vibrates for 30 milliseconds when supported', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });

    vibrateLightly();

    expect(vibrate).toHaveBeenCalledWith(30);
  });

  it('does nothing when the device cannot vibrate', () => {
    vi.stubGlobal('navigator', {});

    expect(() => vibrateLightly()).not.toThrow();
  });
});

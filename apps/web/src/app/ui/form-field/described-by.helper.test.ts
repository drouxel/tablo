import { describe, expect, it } from 'vitest';
import { buildDescribedBy } from './described-by.helper';

describe('buildDescribedBy', () => {
  it('references the hint and the error that are displayed', () => {
    expect(buildDescribedBy('create-pin', { hasHint: true, hasError: true })).toBe(
      'create-pin-hint create-pin-error',
    );
  });

  it('references only what is displayed', () => {
    expect(buildDescribedBy('create-pin', { hasHint: false, hasError: true })).toBe(
      'create-pin-error',
    );
    expect(buildDescribedBy('create-pin', { hasHint: true, hasError: false })).toBe(
      'create-pin-hint',
    );
  });

  it('returns null when nothing is displayed', () => {
    expect(buildDescribedBy('create-pin', { hasHint: false, hasError: false })).toBeNull();
  });
});

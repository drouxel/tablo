import { describe, expect, it } from 'vitest';
import { findPinViolation } from './referee-pin';

describe('findPinViolation', () => {
  it.each(['1234', 'motdepasse-solide', 'a'.repeat(64)])('accepts "%s"', (pin) => {
    expect(findPinViolation(pin)).toBeNull();
  });

  it('rejects a PIN shorter than 4 characters', () => {
    expect(findPinViolation('123')).toBe('PIN_TOO_SHORT');
  });

  it('rejects a PIN longer than 64 characters', () => {
    expect(findPinViolation('a'.repeat(65))).toBe('PIN_TOO_LONG');
  });
});

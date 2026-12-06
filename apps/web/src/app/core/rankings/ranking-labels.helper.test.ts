import { describe, expect, it } from 'vitest';
import { formatPlaceRange } from './ranking-labels.helper';

describe('formatPlaceRange', () => {
  it('shows a single place as its number', () => {
    expect(formatPlaceRange(1, 1)).toBe('1');
    expect(formatPlaceRange(7, 7)).toBe('7');
  });

  it('shows tied places as a range', () => {
    expect(formatPlaceRange(3, 4)).toBe('3e–4e');
    expect(formatPlaceRange(1, 2)).toBe('1er–2e');
    expect(formatPlaceRange(5, 8)).toBe('5e–8e');
  });
});

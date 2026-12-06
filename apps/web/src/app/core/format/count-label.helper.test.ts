import { describe, expect, it } from 'vitest';
import { formatCountLabel } from './count-label.helper';

describe('formatCountLabel', () => {
  it.each([
    [0, '0 joueur'],
    [1, '1 joueur'],
    [2, '2 joueurs'],
    [24, '24 joueurs'],
  ])('writes %i as %s', (count, expected) => {
    expect(formatCountLabel(count, 'joueur', 'joueurs')).toBe(expected);
  });
});

import { describe, expect, it } from 'vitest';
import { normalizeImportKey } from './import-key';

describe('normalizeImportKey', () => {
  it('lowercases and removes accents', () => {
    expect(normalizeImportKey('Compétition')).toBe('competition');
  });

  it('turns every run of non-alphanumeric characters into one space and trims', () => {
    expect(normalizeImportKey('  Nom -- de_famille!  ')).toBe('nom de famille');
  });

  it('returns an empty key for a text without letters or digits', () => {
    expect(normalizeImportKey(' - . ')).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import {
  INVALID_PUBLIC_BASE_URL_MESSAGE,
  resolveEffectiveBaseUrl,
  validatePublicBaseUrlInput,
} from './public-base-url.helper';

describe('resolveEffectiveBaseUrl', () => {
  it('prefers the base URL of the tournament', () => {
    expect(resolveEffectiveBaseUrl('http://192.168.1.50:3000', 'http://localhost:4200')).toBe(
      'http://192.168.1.50:3000',
    );
  });

  it('falls back to the origin of the page', () => {
    expect(resolveEffectiveBaseUrl(null, 'http://localhost:4200')).toBe('http://localhost:4200');
  });
});

describe('validatePublicBaseUrlInput', () => {
  it('normalizes a valid URL', () => {
    expect(validatePublicBaseUrlInput('  http://192.168.1.50:3000/  ')).toEqual({
      isValid: true,
      publicBaseUrl: 'http://192.168.1.50:3000',
    });
  });

  it.each(['', 'tablo.local', 'ftp://tablo.local', 'http://'])('rejects %j', (inputValue) => {
    expect(validatePublicBaseUrlInput(inputValue)).toEqual({
      isValid: false,
      errorMessage: INVALID_PUBLIC_BASE_URL_MESSAGE,
    });
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { accessTokenResponseSchema } from '@tablo/contracts';
import { of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { emptyResponseSchema, resolveApiResult } from './api-request.helper';

const VALID_RESPONSE = { accessToken: 'jwt', expiresAt: '2026-03-14T22:00:00.000Z' };

describe('resolveApiResult', () => {
  it('returns the parsed value of a valid response', async () => {
    const result = await resolveApiResult(of(VALID_RESPONSE), accessTokenResponseSchema);

    expect(result).toEqual({ isOk: true, value: VALID_RESPONSE });
  });

  it('turns a response outside the contract into a technical failure', async () => {
    const result = await resolveApiResult(of({ accessToken: 12 }), accessTokenResponseSchema);

    expect(result).toEqual({ isOk: false, failure: { kind: 'unexpected' } });
  });

  it('turns an HTTP error into a failure', async () => {
    const result = await resolveApiResult(
      throwError(() => new HttpErrorResponse({ status: 0 })),
      accessTokenResponseSchema,
    );

    expect(result).toEqual({ isOk: false, failure: { kind: 'network' } });
  });
});

describe('emptyResponseSchema', () => {
  it('accepts a response without content', async () => {
    const result = await resolveApiResult(of(null), emptyResponseSchema);

    expect(result).toEqual({ isOk: true, value: null });
  });
});

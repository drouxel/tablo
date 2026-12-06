import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import {
  JoseRefereeAccessTokenService,
  REFEREE_ACCESS_TOKEN_LIFETIME_SECONDS,
} from './jose-referee-access-token-service';

const SECRET = 'a-secret-of-at-least-thirty-two-characters';
const CLAIMS = { tournamentId: '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b', refereePinVersion: 3 };
const ISSUED_AT = new Date('2026-11-28T08:00:00.000Z');

describe('JoseRefereeAccessTokenService', () => {
  it('issues a token that verifies back to the same claims', async () => {
    const service = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);

    const issued = await service.issue(CLAIMS);

    await expect(service.verify(issued.token)).resolves.toEqual(CLAIMS);
  });

  it('expires the token 12 hours after issuing', async () => {
    const service = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);

    const issued = await service.issue(CLAIMS);

    expect(issued.expiresAt.getTime() - ISSUED_AT.getTime()).toBe(
      REFEREE_ACCESS_TOKEN_LIFETIME_SECONDS * 1000,
    );
  });

  it('rejects a token once it is expired', async () => {
    const issuer = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);
    const issued = await issuer.issue(CLAIMS);
    const verifierAfterExpiry = new JoseRefereeAccessTokenService(
      SECRET,
      () => new Date(issued.expiresAt.getTime() + 1000),
    );

    await expect(verifierAfterExpiry.verify(issued.token)).resolves.toBeUndefined();
  });

  it('rejects a token signed with another secret', async () => {
    const issued = await new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT).issue(CLAIMS);
    const otherService = new JoseRefereeAccessTokenService(
      'another-secret-of-thirty-two-chars!!',
      () => ISSUED_AT,
    );

    await expect(otherService.verify(issued.token)).resolves.toBeUndefined();
  });

  it('rejects a tampered token and garbage', async () => {
    const service = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);
    const issued = await service.issue(CLAIMS);

    await expect(service.verify(`${issued.token}x`)).resolves.toBeUndefined();
    await expect(service.verify('not-a-jwt')).resolves.toBeUndefined();
  });

  it('rejects a validly signed token that lacks the tournament claims', async () => {
    const service = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);
    const token = await new SignJWT({ tid: 42 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('referee')
      .setExpirationTime(Math.floor(ISSUED_AT.getTime() / 1000) + 600)
      .sign(new TextEncoder().encode(SECRET));

    await expect(service.verify(token)).resolves.toBeUndefined();
  });

  it('rejects a validly signed token that is not a referee token', async () => {
    const service = new JoseRefereeAccessTokenService(SECRET, () => ISSUED_AT);
    const token = await new SignJWT({ tid: CLAIMS.tournamentId, pv: 1 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('someone-else')
      .setExpirationTime(Math.floor(ISSUED_AT.getTime() / 1000) + 600)
      .sign(new TextEncoder().encode(SECRET));

    await expect(service.verify(token)).resolves.toBeUndefined();
  });
});

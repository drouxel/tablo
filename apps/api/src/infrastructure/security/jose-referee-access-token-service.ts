import type {
  IssuedAccessToken,
  RefereeAccessClaims,
  RefereeAccessTokenIssuerPort,
  RefereeAccessTokenVerifierPort,
} from '@tablo/application';
import { SignJWT, jwtVerify } from 'jose';

export const REFEREE_ACCESS_TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;

const SIGNING_ALGORITHM = 'HS256';
const REFEREE_SUBJECT = 'referee';

export class JoseRefereeAccessTokenService
  implements RefereeAccessTokenIssuerPort, RefereeAccessTokenVerifierPort
{
  private readonly signingKey: Uint8Array;

  constructor(
    secret: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.signingKey = new TextEncoder().encode(secret);
  }

  async issue(claims: RefereeAccessClaims): Promise<IssuedAccessToken> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    const expiresAtSeconds = issuedAt + REFEREE_ACCESS_TOKEN_LIFETIME_SECONDS;
    const token = await new SignJWT({ tid: claims.tournamentId, pv: claims.refereePinVersion })
      .setProtectedHeader({ alg: SIGNING_ALGORITHM })
      .setSubject(REFEREE_SUBJECT)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresAtSeconds)
      .sign(this.signingKey);
    return { token, expiresAt: new Date(expiresAtSeconds * 1000) };
  }

  async verify(token: string): Promise<RefereeAccessClaims | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.signingKey, {
        algorithms: [SIGNING_ALGORITHM],
        subject: REFEREE_SUBJECT,
        currentDate: this.now(),
      });
      return toClaims(payload);
    } catch {
      return undefined;
    }
  }
}

function toClaims(payload: Record<string, unknown>): RefereeAccessClaims | undefined {
  const { tid, pv } = payload;
  if (typeof tid !== 'string' || typeof pv !== 'number') {
    return undefined;
  }
  return { tournamentId: tid, refereePinVersion: pv };
}

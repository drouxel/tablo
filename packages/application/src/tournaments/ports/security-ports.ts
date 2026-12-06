export interface PinHasherPort {
  hash(pin: string): Promise<string>;
  verify(pin: string, pinHash: string): Promise<boolean>;
}

export interface RefereeAccessClaims {
  readonly tournamentId: string;
  readonly refereePinVersion: number;
}

export interface IssuedAccessToken {
  readonly token: string;
  readonly expiresAt: Date;
}

export interface RefereeAccessTokenIssuerPort {
  issue(claims: RefereeAccessClaims): Promise<IssuedAccessToken>;
}

export interface RefereeAccessTokenVerifierPort {
  /** Retourne les revendications d'un jeton valide et non expiré, `undefined` sinon. */
  verify(token: string): Promise<RefereeAccessClaims | undefined>;
}

export interface IdGeneratorPort {
  generate(): string;
}

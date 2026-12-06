import type { PinViolation, TournamentConfigurationViolation } from '@tablo/domain';

export type TournamentCreationViolation = TournamentConfigurationViolation | PinViolation;

export class InvalidTournamentConfigurationError extends Error {
  constructor(readonly violations: readonly TournamentCreationViolation[]) {
    super(`Invalid tournament configuration: ${violations.join(', ')}`);
  }
}

export class TournamentNotFoundError extends Error {
  constructor(readonly tournamentId: string) {
    super(`Tournament ${tournamentId} not found`);
  }
}

export class InvalidPinError extends Error {
  constructor() {
    super('Invalid referee PIN');
  }
}

export class UnauthorizedError extends Error {
  constructor() {
    super('Referee access token is missing, invalid or revoked');
  }
}

export class InvalidPublicBaseUrlError extends Error {
  constructor(readonly publicBaseUrl: string) {
    super(`Invalid public base url: ${publicBaseUrl}`);
  }
}

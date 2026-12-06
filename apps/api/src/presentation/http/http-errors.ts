import {
  AlreadyRegisteredError,
  CorrectionBlockedError,
  CorrectionNeedsConfirmationError,
  FinalPhaseAlreadyGeneratedError,
  FinalPhaseNotApplicableError,
  FinalPhaseNotGeneratedError,
  FinalPhaseNotReadyError,
  FinalPhaseResetRefusedError,
  PoolNotFoundError,
  PoolTieOrderInvalidError,
  MatchNotFoundError,
  PlayerBusyError,
  ScoreEntryDisabledError,
  TableNotFoundError,
  TableNotFreeError,
  BracketNameAlreadyUsedError,
  BracketNotEditableError,
  BracketNotFoundError,
  InvalidBracketConfigurationError,
  InvalidPinError,
  InvalidPlayerError,
  InvalidPublicBaseUrlError,
  InvalidTournamentConfigurationError,
  NotRegisteredError,
  PlayerImportRejectedError,
  PlayerInStartedBracketError,
  PlayerNotFoundError,
  PoolMoveRejectedError,
  PoolsNotGeneratableError,
  PoolsNotGeneratedError,
  RegistrationPolicyConflictError,
  TournamentNotFoundError,
  UnauthorizedError,
} from '@tablo/application';
import { API_ERROR_CODES } from '@tablo/contracts';
import {
  InvalidMatchScoreError,
  InvalidMatchStateTransitionError,
  formatMatchScoreViolation,
} from '@tablo/domain';
import type { FastifyInstance } from 'fastify';

export class InvalidRequestError extends Error {
  constructor() {
    super('Request does not match the expected shape');
  }
}

export class CreationKeyInvalidError extends Error {
  constructor() {
    super('Instance creation key is missing or incorrect');
  }
}

interface ErrorResponse {
  readonly statusCode: number;
  readonly body: object;
}

type ErrorMapper = (error: unknown) => ErrorResponse | undefined;

const RATE_LIMITED_STATUS_CODE = 429;

function failure(statusCode: number, error: string, details: object = {}): ErrorResponse {
  return { statusCode, body: { error, ...details } };
}

const mapRequestErrors: ErrorMapper = (error) => {
  if (error instanceof InvalidRequestError) {
    return failure(400, API_ERROR_CODES.invalidRequest);
  }
  if (error instanceof InvalidPublicBaseUrlError) {
    return failure(400, API_ERROR_CODES.invalidPublicBaseUrl);
  }
  if (error instanceof InvalidTournamentConfigurationError) {
    return failure(400, API_ERROR_CODES.invalidTournamentConfiguration, {
      violations: [...error.violations],
    });
  }
  return undefined;
};

const mapAccessErrors: ErrorMapper = (error) => {
  if (error instanceof CreationKeyInvalidError) {
    return failure(403, API_ERROR_CODES.creationKeyInvalid);
  }
  if (error instanceof InvalidPinError) {
    return failure(401, API_ERROR_CODES.invalidPin);
  }
  if (error instanceof UnauthorizedError) {
    return failure(401, API_ERROR_CODES.unauthorized);
  }
  if (error instanceof TournamentNotFoundError) {
    return failure(404, API_ERROR_CODES.tournamentNotFound);
  }
  return undefined;
};

const mapPlayerErrors: ErrorMapper = (error) => {
  if (error instanceof InvalidPlayerError) {
    return failure(400, API_ERROR_CODES.invalidPlayer, { violations: [...error.violations] });
  }
  if (error instanceof PlayerNotFoundError) {
    return failure(404, API_ERROR_CODES.playerNotFound);
  }
  if (error instanceof NotRegisteredError) {
    return failure(404, API_ERROR_CODES.notRegistered);
  }
  if (error instanceof AlreadyRegisteredError) {
    return failure(409, API_ERROR_CODES.alreadyRegistered);
  }
  if (error instanceof PlayerInStartedBracketError) {
    return failure(409, API_ERROR_CODES.playerInStartedBracket);
  }
  return mapRegistrationErrors(error);
};

function mapRegistrationErrors(error: unknown): ErrorResponse | undefined {
  if (error instanceof RegistrationPolicyConflictError) {
    return failure(409, API_ERROR_CODES.registrationPolicyConflict, { conflict: error.conflict });
  }
  if (error instanceof PlayerImportRejectedError) {
    return failure(422, API_ERROR_CODES.playerImportRejected, {
      lineErrors: error.lineErrors,
      hasOnlyForceableErrors: error.hasOnlyForceableErrors,
    });
  }
  return undefined;
}

const mapBracketErrors: ErrorMapper = (error) => {
  if (error instanceof InvalidBracketConfigurationError) {
    return failure(400, API_ERROR_CODES.invalidBracketConfiguration, {
      violations: [...error.violations],
    });
  }
  if (error instanceof BracketNotFoundError) {
    return failure(404, API_ERROR_CODES.bracketNotFound);
  }
  if (error instanceof BracketNameAlreadyUsedError) {
    return failure(409, API_ERROR_CODES.bracketNameAlreadyUsed);
  }
  if (error instanceof BracketNotEditableError) {
    return failure(409, API_ERROR_CODES.bracketNotEditable);
  }
  return mapPoolErrors(error);
};

function mapPoolErrors(error: unknown): ErrorResponse | undefined {
  if (error instanceof PoolsNotGeneratableError) {
    return failure(409, API_ERROR_CODES.poolsNotGeneratable, { violations: [error.reason] });
  }
  if (error instanceof PoolMoveRejectedError) {
    return failure(409, API_ERROR_CODES.poolMoveRejected, { violations: [error.code] });
  }
  if (error instanceof PoolsNotGeneratedError) {
    return failure(409, API_ERROR_CODES.poolsNotGenerated);
  }
  return undefined;
}

const mapMatchErrors: ErrorMapper = (error) => {
  if (error instanceof MatchNotFoundError) {
    return failure(404, API_ERROR_CODES.matchNotFound);
  }
  if (error instanceof TableNotFoundError) {
    return failure(404, API_ERROR_CODES.tableNotFound);
  }
  if (error instanceof TableNotFreeError) {
    return failure(409, API_ERROR_CODES.tableNotFree);
  }
  if (error instanceof PlayerBusyError) {
    return failure(409, API_ERROR_CODES.playerBusy, { busyPlayers: error.busyPlayers });
  }
  return mapMatchRuleErrors(error);
};

function mapMatchRuleErrors(error: unknown): ErrorResponse | undefined {
  if (error instanceof ScoreEntryDisabledError) {
    return failure(403, API_ERROR_CODES.scoreEntryDisabled);
  }
  if (error instanceof InvalidMatchStateTransitionError) {
    return failure(409, API_ERROR_CODES.invalidMatchState, {
      violations: [error.action, error.status],
    });
  }
  if (error instanceof InvalidMatchScoreError) {
    return failure(400, API_ERROR_CODES.invalidMatchScore, {
      violations: error.violations.map(formatMatchScoreViolation),
    });
  }
  return undefined;
}

const mapFinalPhaseErrors: ErrorMapper = (error) => {
  if (error instanceof FinalPhaseNotReadyError) {
    return failure(409, API_ERROR_CODES.finalPhaseNotReady, { blockers: error.blockers });
  }
  if (error instanceof FinalPhaseNotApplicableError) {
    return failure(409, API_ERROR_CODES.finalPhaseNotApplicable);
  }
  if (error instanceof FinalPhaseAlreadyGeneratedError) {
    return failure(409, API_ERROR_CODES.finalPhaseAlreadyGenerated);
  }
  if (error instanceof FinalPhaseNotGeneratedError) {
    return failure(409, API_ERROR_CODES.finalPhaseNotGenerated);
  }
  if (error instanceof FinalPhaseResetRefusedError) {
    return failure(409, API_ERROR_CODES.finalPhaseResetRefused);
  }
  return mapTieOrderAndCorrectionErrors(error);
};

function mapTieOrderAndCorrectionErrors(error: unknown): ErrorResponse | undefined {
  if (error instanceof PoolNotFoundError) {
    return failure(404, API_ERROR_CODES.poolNotFound);
  }
  if (error instanceof PoolTieOrderInvalidError) {
    return failure(400, API_ERROR_CODES.poolTieOrderInvalid);
  }
  if (error instanceof CorrectionBlockedError) {
    return failure(409, API_ERROR_CODES.correctionBlocked, {
      blockingMatches: error.blockingMatches,
    });
  }
  if (error instanceof CorrectionNeedsConfirmationError) {
    return failure(409, API_ERROR_CODES.correctionNeedsConfirmation, {
      invalidatedMatches: error.invalidatedMatches,
    });
  }
  return undefined;
}

const mapBodyParsingError: ErrorMapper = (error) => {
  const isBodyParsingError =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    error.code.startsWith('FST_ERR_CTP_');
  return isBodyParsingError ? failure(400, API_ERROR_CODES.invalidRequest) : undefined;
};

const mapRateLimitError: ErrorMapper = (error) => {
  const isRateLimited =
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    error.statusCode === RATE_LIMITED_STATUS_CODE;
  return isRateLimited
    ? failure(RATE_LIMITED_STATUS_CODE, API_ERROR_CODES.tooManyRequests)
    : undefined;
};

const ERROR_MAPPERS: readonly ErrorMapper[] = [
  mapRequestErrors,
  mapAccessErrors,
  mapPlayerErrors,
  mapBracketErrors,
  mapMatchErrors,
  mapFinalPhaseErrors,
  mapBodyParsingError,
  mapRateLimitError,
];

export function registerErrorHandler(server: FastifyInstance): void {
  server.setErrorHandler((error, request, reply) => {
    const response = toErrorResponse(error);
    if (response.statusCode >= 500) {
      request.log.error(error);
    }
    return reply.code(response.statusCode).send(response.body);
  });
}

function toErrorResponse(error: unknown): ErrorResponse {
  for (const mapError of ERROR_MAPPERS) {
    const response = mapError(error);
    if (response !== undefined) {
      return response;
    }
  }
  return failure(500, 'INTERNAL_ERROR');
}

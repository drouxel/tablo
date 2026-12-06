import {
  buildTableNumbers,
  findPinViolation,
  findTournamentConfigurationViolations,
  type TournamentConfiguration,
} from '@tablo/domain';
import { InvalidTournamentConfigurationError, type TournamentCreationViolation } from '../errors';
import type {
  IssuedAccessToken,
  PinHasherPort,
  RefereeAccessTokenIssuerPort,
  IdGeneratorPort,
} from '../ports/security-ports';
import type { TournamentWritePort } from '../ports/tournament-ports';

export interface CreateTournamentCommand extends TournamentConfiguration {
  readonly pin: string;
}

export interface CreateTournamentDependencies {
  readonly tournamentWritePort: TournamentWritePort;
  readonly pinHasher: PinHasherPort;
  readonly accessTokenIssuer: RefereeAccessTokenIssuerPort;
  readonly idGenerator: IdGeneratorPort;
}

export interface CreatedTournament {
  readonly tournamentId: string;
  readonly accessToken: IssuedAccessToken;
}

/** Crée le tournoi et ses tables `LIBRE`, puis ouvre une session juge-arbitre. */
export async function createTournament(
  dependencies: CreateTournamentDependencies,
  command: CreateTournamentCommand,
): Promise<CreatedTournament> {
  const violations = findCreationViolations(command);
  if (violations.length > 0) {
    throw new InvalidTournamentConfigurationError(violations);
  }

  const tournamentId = dependencies.idGenerator.generate();
  await dependencies.tournamentWritePort.createWithTables({
    id: tournamentId,
    name: command.name.trim(),
    date: command.date,
    multiBracketPolicy: command.multiBracketPolicy,
    scoreEntryMode: command.scoreEntryMode,
    refereePinHash: await dependencies.pinHasher.hash(command.pin),
    tableNumbers: buildTableNumbers(command.tableCount),
  });
  const accessToken = await dependencies.accessTokenIssuer.issue({
    tournamentId,
    refereePinVersion: 1,
  });
  return { tournamentId, accessToken };
}

function findCreationViolations(command: CreateTournamentCommand): TournamentCreationViolation[] {
  const pinViolation = findPinViolation(command.pin);
  return [
    ...findTournamentConfigurationViolations(command),
    ...(pinViolation === null ? [] : [pinViolation]),
  ];
}

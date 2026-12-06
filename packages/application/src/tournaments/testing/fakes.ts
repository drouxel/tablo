import type {
  IssuedAccessToken,
  PinHasherPort,
  RefereeAccessClaims,
  RefereeAccessTokenIssuerPort,
  RefereeAccessTokenVerifierPort,
  IdGeneratorPort,
} from '../ports/security-ports';
import type {
  NewTournament,
  TableRecord,
  TournamentReadPort,
  TournamentRecord,
  TournamentWritePort,
} from '../ports/tournament-ports';

export class InMemoryTournamentStore implements TournamentReadPort, TournamentWritePort {
  readonly tournaments = new Map<string, TournamentRecord>();
  readonly tables = new Map<string, TableRecord[]>();

  createWithTables(tournament: NewTournament): Promise<void> {
    this.tournaments.set(tournament.id, {
      id: tournament.id,
      name: tournament.name,
      date: tournament.date,
      tableCount: tournament.tableNumbers.length,
      multiBracketPolicy: tournament.multiBracketPolicy,
      scoreEntryMode: tournament.scoreEntryMode,
      publicBaseUrl: null,
      refereePinHash: tournament.refereePinHash,
      refereePinVersion: 1,
    });
    this.tables.set(
      tournament.id,
      tournament.tableNumbers.map((number) => ({ number, status: 'LIBRE' })),
    );
    return Promise.resolve();
  }

  updatePublicBaseUrl(tournamentId: string, publicBaseUrl: string | null): Promise<void> {
    const tournament = this.tournaments.get(tournamentId);
    if (tournament !== undefined) {
      this.tournaments.set(tournamentId, { ...tournament, publicBaseUrl });
    }
    return Promise.resolve();
  }

  findById(tournamentId: string): Promise<TournamentRecord | undefined> {
    return Promise.resolve(this.tournaments.get(tournamentId));
  }

  findTablesByTournamentId(tournamentId: string): Promise<TableRecord[]> {
    return Promise.resolve(this.tables.get(tournamentId) ?? []);
  }

  bumpPinVersion(tournamentId: string): void {
    const tournament = this.tournaments.get(tournamentId);
    if (tournament !== undefined) {
      this.tournaments.set(tournamentId, {
        ...tournament,
        refereePinVersion: tournament.refereePinVersion + 1,
      });
    }
  }
}

export class FakePinHasher implements PinHasherPort {
  hash(pin: string): Promise<string> {
    return Promise.resolve(`hashed:${pin}`);
  }

  verify(pin: string, pinHash: string): Promise<boolean> {
    return Promise.resolve(pinHash === `hashed:${pin}`);
  }
}

export class FakeAccessTokenService
  implements RefereeAccessTokenIssuerPort, RefereeAccessTokenVerifierPort
{
  private readonly claimsByToken = new Map<string, RefereeAccessClaims>();

  issue(claims: RefereeAccessClaims): Promise<IssuedAccessToken> {
    const token = `token-${this.claimsByToken.size + 1}`;
    this.claimsByToken.set(token, claims);
    return Promise.resolve({ token, expiresAt: new Date('2026-11-28T22:00:00.000Z') });
  }

  verify(token: string): Promise<RefereeAccessClaims | undefined> {
    return Promise.resolve(this.claimsByToken.get(token));
  }
}

export class SequentialIdGenerator implements IdGeneratorPort {
  private lastIdentifier = 0;

  constructor(private readonly prefix = 'id') {}

  generate(): string {
    this.lastIdentifier += 1;
    return `${this.prefix}-${this.lastIdentifier}`;
  }
}

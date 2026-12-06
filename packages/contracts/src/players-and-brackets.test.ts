import { describe, expect, it } from 'vitest';
import {
  bracketConfigurationRequestSchema,
  bracketDetailSchema,
  buildAdminGeneratePoolsPath,
  buildAdminMovePlayerPath,
  buildAdminStartBracketPath,
} from './brackets';
import {
  buildAdminPlayerRegistrationPath,
  buildAdminPlayerStatusPath,
  buildAdminPlayersImportPath,
  importRejectedResponseSchema,
  registerPlayerRequestSchema,
  registrationConflictSchema,
} from './players';

const ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';
const OTHER_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0c';

describe('player paths', () => {
  it('nests players under the tournament admin area', () => {
    expect(buildAdminPlayerStatusPath(ID, OTHER_ID)).toBe(
      `/api/t/${ID}/admin/players/${OTHER_ID}/status`,
    );
    expect(buildAdminPlayerRegistrationPath(ID, OTHER_ID, ID)).toBe(
      `/api/t/${ID}/admin/players/${OTHER_ID}/registrations/${ID}`,
    );
    expect(buildAdminPlayersImportPath(ID)).toBe(`/api/t/${ID}/admin/players/import`);
  });
});

describe('bracket paths', () => {
  it('nests pool and start actions under the bracket', () => {
    expect(buildAdminGeneratePoolsPath(ID, OTHER_ID)).toBe(
      `/api/t/${ID}/admin/brackets/${OTHER_ID}/pools/generate`,
    );
    expect(buildAdminMovePlayerPath(ID, OTHER_ID)).toBe(
      `/api/t/${ID}/admin/brackets/${OTHER_ID}/pools/move`,
    );
    expect(buildAdminStartBracketPath(ID, OTHER_ID)).toBe(
      `/api/t/${ID}/admin/brackets/${OTHER_ID}/start`,
    );
  });
});

describe('schemas', () => {
  it('accepts a registration request with or without the force flag', () => {
    expect(registerPlayerRequestSchema.safeParse({ bracketId: ID }).success).toBe(true);
    expect(
      registerPlayerRequestSchema.safeParse({ bracketId: ID, shouldForce: true }).success,
    ).toBe(true);
    expect(registerPlayerRequestSchema.safeParse({ bracketId: 'x' }).success).toBe(false);
  });

  it('describes both registration conflicts', () => {
    expect(
      registrationConflictSchema.safeParse({
        kind: 'MAX_BRACKETS_REACHED',
        maximumBracketsPerPlayer: 2,
      }).success,
    ).toBe(true);
    expect(
      registrationConflictSchema.safeParse({
        kind: 'EXCLUSIVE_GROUP_CONFLICT',
        conflictingBracketIds: [ID],
      }).success,
    ).toBe(true);
    expect(registrationConflictSchema.safeParse({ kind: 'OTHER' }).success).toBe(false);
  });

  it('accepts a bracket configuration with or without pool phase', () => {
    const base = {
      name: 'Open',
      format: 'TABLEAU_DIRECT',
      setsToWin: 3,
      pointsPerSet: 11,
      exclusiveGroup: null,
      poolPhase: null,
    };

    expect(bracketConfigurationRequestSchema.safeParse(base).success).toBe(true);
    expect(
      bracketConfigurationRequestSchema.safeParse({
        ...base,
        format: 'POULES_PUIS_TABLEAU',
        poolPhase: {
          poolSize: 4,
          qualifiersPerPool: 2,
          hasConsolation: true,
          hasMainFullRanking: false,
          hasConsolationFullRanking: false,
        },
      }).success,
    ).toBe(true);
    expect(bracketConfigurationRequestSchema.safeParse({ ...base, format: 'X' }).success).toBe(
      false,
    );
  });

  it('accepts a bracket detail with pools and matches', () => {
    const detail = {
      bracket: {
        id: ID,
        name: 'Open',
        format: 'POULE_UNIQUE',
        setsToWin: 3,
        pointsPerSet: 11,
        exclusiveGroup: null,
        poolPhase: null,
        status: 'BROUILLON',
        registeredPlayerCount: 3,
      },
      pools: [{ id: OTHER_ID, name: 'A', playerIds: [ID] }],
      matches: [
        {
          id: ID,
          poolId: OTHER_ID,
          position: 1,
          player1Id: ID,
          player2Id: null,
          status: 'PRET',
          tableNumber: null,
          sets: null,
          winnerId: null,
          forfeitedPlayerId: null,
        },
      ],
    };

    expect(bracketDetailSchema.safeParse(detail).success).toBe(true);
  });

  it('accepts a rejected import with its line errors', () => {
    expect(
      importRejectedResponseSchema.safeParse({
        error: 'PLAYER_IMPORT_REJECTED',
        lineErrors: [{ lineNumber: 2, code: 'UNKNOWN_BRACKET', detail: 'Open' }],
        hasOnlyForceableErrors: false,
      }).success,
    ).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import {
  buildAdminLoginPath,
  buildAdminSettingsPath,
  buildAdminTournamentPath,
  buildTournamentPath,
  createTournamentRequestSchema,
  multiBracketPolicySchema,
  tournamentAdminViewSchema,
} from './tournaments';

const TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';

describe('tournament paths', () => {
  it('prefixes every route with the tournament identifier', () => {
    expect(buildTournamentPath(TOURNAMENT_ID)).toBe(`/api/t/${TOURNAMENT_ID}`);
    expect(buildAdminLoginPath(TOURNAMENT_ID)).toBe(`/api/t/${TOURNAMENT_ID}/admin/login`);
    expect(buildAdminTournamentPath(TOURNAMENT_ID)).toBe(
      `/api/t/${TOURNAMENT_ID}/admin/tournament`,
    );
    expect(buildAdminSettingsPath(TOURNAMENT_ID)).toBe(`/api/t/${TOURNAMENT_ID}/admin/settings`);
  });
});

describe('multiBracketPolicySchema', () => {
  it('requires the maximum for the MAX_N policy', () => {
    expect(multiBracketPolicySchema.safeParse({ kind: 'MAX_N' }).success).toBe(false);
    expect(
      multiBracketPolicySchema.safeParse({ kind: 'MAX_N', maximumBracketsPerPlayer: 2 }).success,
    ).toBe(true);
  });

  it('rejects an unknown policy', () => {
    expect(multiBracketPolicySchema.safeParse({ kind: 'ANYTHING' }).success).toBe(false);
  });
});

describe('createTournamentRequestSchema', () => {
  const validRequest = {
    name: 'Tournoi Interne Automne',
    date: '2026-11-28',
    tableCount: 12,
    multiBracketPolicy: { kind: 'UNLIMITED' },
    scoreEntryMode: 'HYBRID',
    pin: '1234',
  };

  it('accepts a complete request', () => {
    expect(createTournamentRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it('rejects an unknown score entry mode', () => {
    expect(
      createTournamentRequestSchema.safeParse({ ...validRequest, scoreEntryMode: 'SMOKE' }).success,
    ).toBe(false);
  });

  it('rejects a fractional table count', () => {
    expect(
      createTournamentRequestSchema.safeParse({ ...validRequest, tableCount: 2.5 }).success,
    ).toBe(false);
  });
});

describe('tournamentAdminViewSchema', () => {
  it('accepts a tournament with its tables and no custom base url', () => {
    const view = {
      id: TOURNAMENT_ID,
      name: 'Tournoi',
      date: '2026-11-28',
      tableCount: 1,
      scoreEntryMode: 'QR_CODE',
      multiBracketPolicy: { kind: 'EXCLUSIVE_GROUPS' },
      publicBaseUrl: null,
      isPublicBaseUrlCustomized: false,
      tables: [{ number: 1, status: 'LIBRE' }],
    };

    expect(tournamentAdminViewSchema.safeParse(view).success).toBe(true);
  });
});

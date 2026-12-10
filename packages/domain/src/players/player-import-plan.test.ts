import { describe, expect, it } from 'vitest';
import type { PlayerImportRow } from './form-import-types';
import {
  planPlayerImport,
  type ImportableBracket,
  type PlayerImportContext,
} from './player-import-plan';
import { buildPlayerKey } from './player-rules';

const BRACKETS: ImportableBracket[] = [
  { id: 'seniors', name: 'Seniors M', exclusiveGroup: 'matin', status: 'BROUILLON' },
  { id: 'dames', name: 'Dames', exclusiveGroup: null, status: 'BROUILLON' },
  { id: 'open', name: 'Open', exclusiveGroup: 'matin', status: 'BROUILLON' },
  { id: 'loisirs', name: 'Loisirs', exclusiveGroup: null, status: 'BROUILLON' },
  { id: 'closed', name: 'Vétérans', exclusiveGroup: null, status: 'ACTIF' },
];

function toRows(text: string): PlayerImportRow[] {
  return text
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line, index) => {
      const [lastName = '', firstName = '', rating = '0', brackets = ''] = line.split(';');
      return {
        lineNumber: index + 1,
        lastName,
        firstName,
        rating: Number(rating),
        bracketNames: brackets
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name.length > 0),
      };
    });
}

function plan(csv: string, overrides: Partial<PlayerImportContext> = {}) {
  return planPlayerImport(toRows(csv), {
    policy: { kind: 'UNLIMITED' },
    brackets: BRACKETS,
    existingPlayerKeys: new Set(),
    shouldForcePolicyConflicts: false,
    ...overrides,
  });
}

describe('planPlayerImport', () => {
  it('plans every player with the identifiers of the brackets they join', () => {
    const result = plan('Martin;Lucas;1790;seniors m, DAMES\nDupont;Léa;650;Open');

    expect(result.errors).toEqual([]);
    expect(result.players).toEqual([
      {
        lineNumber: 1,
        lastName: 'Martin',
        firstName: 'Lucas',
        rating: 1790,
        bracketIds: ['seniors', 'dames'],
      },
      { lineNumber: 2, lastName: 'Dupont', firstName: 'Léa', rating: 650, bracketIds: ['open'] },
    ]);
  });

  it('joins a bracket listed twice only once', () => {
    expect(plan('Martin;Lucas;1;Dames, dames').players[0]?.bracketIds).toEqual(['dames']);
  });

  it('reports an unknown bracket and a bracket that is no longer open', () => {
    const result = plan('Martin;Lucas;1;Inconnu\nDupont;Léa;1;Vétérans');

    expect(result.errors).toEqual([
      { lineNumber: 1, code: 'UNKNOWN_BRACKET', detail: 'Inconnu' },
      { lineNumber: 2, code: 'BRACKET_NOT_OPEN', detail: 'Vétérans' },
    ]);
  });

  it('reports a duplicate inside the file and a player that already exists', () => {
    const result = plan('Martin;Lucas;1\nMARTIN;lucas;2\nDupont;Léa;1', {
      existingPlayerKeys: new Set([buildPlayerKey('Léa', 'Dupont')]),
    });

    expect(result.errors).toEqual([
      { lineNumber: 2, code: 'DUPLICATE_IN_FILE', detail: null },
      { lineNumber: 3, code: 'PLAYER_ALREADY_EXISTS', detail: null },
    ]);
  });

  it('applies the maximum of brackets per player and lets the referee force it', () => {
    const csv = 'Martin;Lucas;1;Seniors M, Dames, Loisirs';
    const policy = { kind: 'MAX_N', maximumBracketsPerPlayer: 2 } as const;

    const rejected = plan(csv, { policy });
    const forced = plan(csv, { policy, shouldForcePolicyConflicts: true });

    expect(rejected.errors).toEqual([
      { lineNumber: 1, code: 'POLICY_CONFLICT', detail: 'MAX_BRACKETS_REACHED' },
    ]);
    expect(rejected.hasOnlyForceableErrors).toBe(true);
    expect(forced.errors).toEqual([]);
    expect(forced.players[0]?.bracketIds).toEqual(['seniors', 'dames', 'loisirs']);
  });

  it('applies exclusive groups', () => {
    const result = plan('Martin;Lucas;1;Seniors M, Open', { policy: { kind: 'EXCLUSIVE_GROUPS' } });

    expect(result.errors).toEqual([
      { lineNumber: 1, code: 'POLICY_CONFLICT', detail: 'EXCLUSIVE_GROUP_CONFLICT' },
    ]);
  });

  it('does not offer to force when a non-forceable error is present too', () => {
    const result = plan('Martin;Lucas;1;Seniors M, Open, Inconnu', {
      policy: { kind: 'EXCLUSIVE_GROUPS' },
    });

    expect(result.errors.map((error) => error.code)).toEqual([
      'POLICY_CONFLICT',
      'UNKNOWN_BRACKET',
    ]);
    expect(result.hasOnlyForceableErrors).toBe(false);
  });

  it('plans nothing and reports no error for an empty file', () => {
    expect(plan('')).toEqual({ players: [], errors: [], hasOnlyForceableErrors: false });
  });
});

import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../api/api-failure';
import { describeRoomFailure, isStaleRoomState } from './room-failure.helper';

const PLAYER_ID = '0190a1b2-c3d4-7e5f-8a6b-000000000001';

function apiFailure(code: string, body?: unknown): ApiFailure {
  return { kind: 'api', code, violations: [], body };
}

describe('describeRoomFailure', () => {
  it.each([
    ['TABLE_NOT_FREE', "Cette table n'est plus libre. La salle est actualisée."],
    ['INVALID_MATCH_STATE', 'Ce match a changé entre-temps. La salle est actualisée.'],
    ['MATCH_NOT_FOUND', "Ce match n'existe plus. La salle est actualisée."],
    ['TABLE_NOT_FOUND', "Cette table n'existe pas. La salle est actualisée."],
    ['INVALID_MATCH_SCORE', 'Le serveur refuse ce score. Vérifiez les manches saisies.'],
    ['SOMETHING_ELSE', 'Une erreur inattendue est survenue. Réessayez.'],
  ])('describes %s', (code, message) => {
    expect(describeRoomFailure(apiFailure(code))).toBe(message);
  });

  it('names the busy players with their table', () => {
    const failure = apiFailure('PLAYER_BUSY', {
      error: 'PLAYER_BUSY',
      busyPlayers: [{ playerId: PLAYER_ID, tableNumber: 3 }],
    });

    expect(describeRoomFailure(failure, new Map([[PLAYER_ID, 'Lucas Martin']]))).toBe(
      'Lucas Martin est déjà sur la table T03. La salle est actualisée.',
    );
    expect(describeRoomFailure(failure)).toContain('Un joueur est déjà sur la table T03.');
  });

  it('falls back to a generic busy message when the body is unreadable', () => {
    expect(describeRoomFailure(apiFailure('PLAYER_BUSY', { error: 'PLAYER_BUSY' }))).toBe(
      'Un joueur de ce match est déjà sur une table. La salle est actualisée.',
    );
    expect(
      describeRoomFailure(apiFailure('PLAYER_BUSY', { error: 'PLAYER_BUSY', busyPlayers: [] })),
    ).toContain('Un joueur de ce match');
  });

  it('describes network and technical failures', () => {
    expect(describeRoomFailure({ kind: 'network' })).toBe(
      'Impossible de joindre le serveur. Réessayez.',
    );
    expect(describeRoomFailure({ kind: 'unexpected' })).toBe(
      'Une erreur inattendue est survenue. Réessayez.',
    );
  });
});

describe('isStaleRoomState', () => {
  it.each([
    'TABLE_NOT_FREE',
    'PLAYER_BUSY',
    'INVALID_MATCH_STATE',
    'MATCH_NOT_FOUND',
    'TABLE_NOT_FOUND',
  ])('treats %s as a stale room', (code) => {
    expect(isStaleRoomState(apiFailure(code))).toBe(true);
  });

  it('does not treat score refusals or technical failures as stale', () => {
    expect(isStaleRoomState(apiFailure('INVALID_MATCH_SCORE'))).toBe(false);
    expect(isStaleRoomState({ kind: 'network' })).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { planKnockoutCorrection, InvalidKnockoutCorrectionError } from './knockout-correction';
import { computeKnockoutPlacements } from './knockout-placements';
import {
  findNextAutomaticForfeit,
  isKnockoutComplete,
  resolveKnockout,
} from './knockout-resolution';
import { buildKnockoutStructure } from './knockout-structure';
import type { KnockoutNodeState, KnockoutPlacement, PlaceRange } from './knockout-types';
import {
  createPlayerIds,
  createRandomSource,
  playNextReadyNode,
  simulateTournament,
} from './test-support/knockout-simulation';

const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 16, 19, 20, 33];

function build(entrantCount: number, hasFullRanking: boolean) {
  return buildKnockoutStructure({ tree: 'MAIN', entrantCount, hasFullRanking });
}

function finished(winnerId: string, loserId: string): KnockoutNodeState {
  return { status: 'TERMINE', outcome: { winnerId, loserId } };
}

function placesToKey(places: PlaceRange): string {
  return `${places.from}-${places.to}`;
}

describe.each([true, false])('simulated tournaments (full ranking: %s)', (hasFullRanking) => {
  it.each(COUNTS)('ranks every player exactly once for %i entrants', (entrantCount) => {
    const structure = build(entrantCount, hasFullRanking);
    const playerIds = createPlayerIds(entrantCount);
    const states = simulateTournament(structure, playerIds, createRandomSource(entrantCount));
    const resolved = resolveKnockout(structure, playerIds, states);
    const placements = computeKnockoutPlacements(structure, playerIds, resolved);

    expect(isKnockoutComplete(structure, resolved)).toBe(true);
    expect(
      placements.map((placement) => placement.playerId).sort((a, b) => a.localeCompare(b)),
    ).toEqual([...playerIds].sort((a, b) => a.localeCompare(b)));
    expect(placements.every((placement) => placement.isFinal)).toBe(true);
    expectConsistentPlaces(placements, entrantCount, hasFullRanking);
    const finalWinner = resolved.find((node) => node.key === 'MAIN/R2/1')?.outcome?.winnerId;
    if (entrantCount > 1) {
      expect(placements.find((placement) => placement.playerId === finalWinner)?.places).toEqual({
        from: 1,
        to: 1,
      });
    }
  });
});

function expectConsistentPlaces(
  placements: readonly KnockoutPlacement[],
  entrantCount: number,
  hasFullRanking: boolean,
): void {
  const sizes = new Map<string, number>();
  placements.forEach((placement) => {
    const key = placesToKey(placement.places);
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  });
  const ranges = [...sizes.keys()]
    .map((key) => key.split('-').map(Number) as [number, number])
    .sort((first, second) => first[0] - second[0]);
  let nextPlace = 1;
  ranges.forEach(([from, to]) => {
    expect(from).toBe(nextPlace);
    expect(sizes.get(`${from}-${to}`)).toBe(to - from + 1);
    nextPlace = to + 1;
  });
  expect(nextPlace).toBe(entrantCount + 1);
  if (hasFullRanking) {
    expect(ranges.every(([from, to]) => from === to)).toBe(true);
  }
}

describe('placements before the end', () => {
  it('only lists decided places, sorted', () => {
    const structure = build(4, true);
    const playerIds = createPlayerIds(4);
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R4/1', finished('p3', 'p0')],
      ['MAIN/R4/2', finished('p1', 'p2')],
      ['MAIN/R2/1', finished('p3', 'p1')],
    ]);
    const resolved = resolveKnockout(structure, playerIds, states);

    expect(isKnockoutComplete(structure, resolved)).toBe(false);
    expect(
      computeKnockoutPlacements(structure, playerIds, resolved).map((placement) => [
        placement.playerId,
        placement.places.from,
      ]),
    ).toEqual([
      ['p3', 1],
      ['p1', 2],
    ]);
  });

  it('places a lone entrant and skips unresolved direct placements', () => {
    const lone = build(1, false);
    expect(
      computeKnockoutPlacements(lone, ['p0'], resolveKnockout(lone, ['p0'], new Map())),
    ).toEqual([{ playerId: 'p0', places: { from: 1, to: 1 }, isFinal: true }]);

    const withBarrage = build(3, true);
    expect(
      computeKnockoutPlacements(
        withBarrage,
        createPlayerIds(3),
        resolveKnockout(withBarrage, createPlayerIds(3), new Map()),
      ),
    ).toEqual([]);
  });

  it('is complete for an empty list of nodes', () => {
    expect(isKnockoutComplete(build(1, false), [])).toBe(true);
  });
});

describe('resolveKnockout', () => {
  const structure = build(4, false);
  const playerIds = createPlayerIds(4);

  it('waits for missing players and is ready once both are known', () => {
    const resolved = resolveKnockout(structure, playerIds, new Map());
    expect(resolved.map((node) => [node.key, node.status, node.player1Id, node.player2Id])).toEqual(
      [
        ['MAIN/R4/1', 'PRET', 'p0', 'p3'],
        ['MAIN/R4/2', 'PRET', 'p1', 'p2'],
        ['MAIN/R2/1', 'EN_ATTENTE', null, null],
      ],
    );
  });

  it('keeps in-progress states and detects stale results', () => {
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R4/1', { status: 'EN_COURS', outcome: null }],
      ['MAIN/R4/2', { status: 'A_VALIDER', outcome: null }],
      ['MAIN/R2/1', finished('p0', 'p1')],
    ]);
    const resolved = resolveKnockout(structure, playerIds, states);

    expect(resolved.map((node) => node.status)).toEqual(['EN_COURS', 'A_VALIDER', 'EN_ATTENTE']);
    expect(resolved[2]).toMatchObject({ outcome: null, isOutcomeStale: true });
  });

  it('ignores in-progress states when players are missing', () => {
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R2/1', { status: 'EN_COURS', outcome: null }],
    ]);
    expect(resolveKnockout(structure, playerIds, states)[2]).toMatchObject({
      status: 'EN_ATTENTE',
      isOutcomeStale: false,
    });
  });

  it('marks a finished result stale when its players changed or are missing', () => {
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R4/1', finished('p0', 'p3')],
      ['MAIN/R4/2', finished('p1', 'p2')],
      ['MAIN/R2/1', finished('p0', 'p1')],
    ]);
    const changed = new Map(states).set('MAIN/R4/1', finished('p3', 'p0'));
    const mismatching = new Map(states).set('MAIN/R4/2', finished('p1', 'p0'));
    const withoutOutcome = new Map(states).set('MAIN/R4/2', { status: 'TERMINE', outcome: null });

    expect(resolveKnockout(structure, playerIds, states)[2]).toMatchObject({
      status: 'TERMINE',
      isOutcomeStale: false,
    });
    expect(resolveKnockout(structure, playerIds, changed)[2]).toMatchObject({
      status: 'PRET',
      outcome: null,
      isOutcomeStale: true,
    });
    expect(resolveKnockout(structure, playerIds, mismatching)[1]).toMatchObject({
      status: 'PRET',
      isOutcomeStale: true,
    });
    expect(resolveKnockout(structure, playerIds, withoutOutcome)[2]).toMatchObject({
      status: 'EN_ATTENTE',
      isOutcomeStale: true,
    });
  });

  it('accepts a result recorded with reversed player order', () => {
    const states = new Map<string, KnockoutNodeState>([['MAIN/R4/1', finished('p3', 'p0')]]);
    expect(resolveKnockout(structure, playerIds, states)[0]?.status).toBe('TERMINE');
  });
});

describe('planKnockoutCorrection', () => {
  const structure = build(8, false);
  const playerIds = createPlayerIds(8);
  const quarterKey = 'MAIN/R8/1';

  function playedUntil(stopBefore: string): Map<string, KnockoutNodeState> {
    const states = new Map<string, KnockoutNodeState>();
    const random = createRandomSource(3);
    for (let next = playNextReadyNode(structure, playerIds, states, random); next;) {
      if (next.key === stopBefore) {
        states.delete(next.key);
        break;
      }
      next = playNextReadyNode(structure, playerIds, states, random);
    }
    return states;
  }

  function reversed(states: Map<string, KnockoutNodeState>, key: string) {
    const outcome = states.get(key)?.outcome;
    return { winnerId: outcome?.loserId as string, loserId: outcome?.winnerId as string };
  }

  it('is empty when the winner does not change', () => {
    const states = playedUntil('none');
    const outcome = states.get(quarterKey)?.outcome;
    const plan = planKnockoutCorrection(structure, playerIds, states, quarterKey, {
      winnerId: outcome?.winnerId as string,
      loserId: outcome?.loserId as string,
    });
    expect(plan).toEqual({
      blockingNodeKeys: [],
      invalidatedNodeKeys: [],
      isConfirmationRequired: false,
    });
  });

  it('invalidates the played downstream matches in cascade', () => {
    const states = playedUntil('none');
    const plan = planKnockoutCorrection(
      structure,
      playerIds,
      states,
      quarterKey,
      reversed(states, quarterKey),
    );
    const resolvedBefore = resolveKnockout(structure, playerIds, states);
    const semiKey = resolvedBefore.find(
      (node) =>
        node.key.includes('R4') &&
        [node.player1Id, node.player2Id].includes(
          states.get(quarterKey)?.outcome?.winnerId as string,
        ),
    )?.key as string;

    expect(plan.isConfirmationRequired).toBe(true);
    expect(plan.blockingNodeKeys).toEqual([]);
    expect(plan.invalidatedNodeKeys[0]).toBe(semiKey);
    expect(plan.invalidatedNodeKeys).not.toContain(quarterKey);
    expect(plan.invalidatedNodeKeys.length).toBeGreaterThanOrEqual(1);
  });

  it('blocks when a downstream match is in progress', () => {
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R8/1', finished('p0', 'p7')],
      ['MAIN/R8/2', finished('p3', 'p4')],
      ['MAIN/R4/1', { status: 'EN_COURS', outcome: null }],
    ]);
    const plan = planKnockoutCorrection(structure, playerIds, states, 'MAIN/R8/1', {
      winnerId: 'p7',
      loserId: 'p0',
    });
    expect(plan).toEqual({
      blockingNodeKeys: ['MAIN/R4/1'],
      invalidatedNodeKeys: [],
      isConfirmationRequired: false,
    });
  });

  it('is empty of confirmation when no downstream match was played', () => {
    const states = new Map<string, KnockoutNodeState>([['MAIN/R8/1', finished('p0', 'p7')]]);
    expect(
      planKnockoutCorrection(structure, playerIds, states, 'MAIN/R8/1', {
        winnerId: 'p7',
        loserId: 'p0',
      }),
    ).toEqual({ blockingNodeKeys: [], invalidatedNodeKeys: [], isConfirmationRequired: false });
  });

  it('cascades through a finished semi-final and final', () => {
    const states = new Map<string, KnockoutNodeState>([
      ['MAIN/R8/1', finished('p0', 'p7')],
      ['MAIN/R8/2', finished('p3', 'p4')],
      ['MAIN/R4/1', finished('p0', 'p3')],
      ['MAIN/R8/3', finished('p1', 'p6')],
      ['MAIN/R8/4', finished('p2', 'p5')],
      ['MAIN/R4/2', finished('p1', 'p2')],
      ['MAIN/R2/1', finished('p0', 'p1')],
    ]);
    const plan = planKnockoutCorrection(structure, playerIds, states, 'MAIN/R8/1', {
      winnerId: 'p7',
      loserId: 'p0',
    });
    expect(plan).toEqual({
      blockingNodeKeys: [],
      invalidatedNodeKeys: ['MAIN/R4/1', 'MAIN/R2/1'],
      isConfirmationRequired: true,
    });
  });

  it('rejects a node that is unknown or not finished', () => {
    const outcome = { winnerId: 'p0', loserId: 'p7' };
    expect(() =>
      planKnockoutCorrection(structure, playerIds, new Map(), quarterKey, outcome),
    ).toThrow(InvalidKnockoutCorrectionError);
    expect(() => planKnockoutCorrection(structure, playerIds, new Map(), 'nope', outcome)).toThrow(
      InvalidKnockoutCorrectionError,
    );
  });
});

describe('findNextAutomaticForfeit', () => {
  const structure = build(4, false);
  const playerIds = createPlayerIds(4);

  it('forfeits the first ready match involving a forfeited player', () => {
    const resolved = resolveKnockout(structure, playerIds, new Map());
    expect(findNextAutomaticForfeit(resolved, new Set(['p2']))).toEqual({
      nodeKey: 'MAIN/R4/2',
      forfeitedPlayerId: 'p2',
      winnerId: 'p1',
    });
    expect(findNextAutomaticForfeit(resolved, new Set(['p0', 'p3']))).toEqual({
      nodeKey: 'MAIN/R4/1',
      forfeitedPlayerId: 'p0',
      winnerId: 'p3',
    });
  });

  it('chains through the following rounds and ignores finished or waiting matches', () => {
    const states = new Map<string, KnockoutNodeState>([['MAIN/R4/1', finished('p0', 'p3')]]);
    const forfeited = new Set(['p0', 'p1', 'p2']);
    const first = findNextAutomaticForfeit(
      resolveKnockout(structure, playerIds, states),
      forfeited,
    );
    expect(first?.nodeKey).toBe('MAIN/R4/2');

    states.set('MAIN/R4/2', finished('p2', 'p1'));
    expect(
      findNextAutomaticForfeit(resolveKnockout(structure, playerIds, states), forfeited),
    ).toEqual({ nodeKey: 'MAIN/R2/1', forfeitedPlayerId: 'p0', winnerId: 'p2' });
  });

  it('returns nothing when nobody is forfeited', () => {
    const resolved = resolveKnockout(structure, playerIds, new Map());
    expect(findNextAutomaticForfeit(resolved, new Set())).toBeUndefined();
    expect(findNextAutomaticForfeit([], new Set(['p0']))).toBeUndefined();
  });
});

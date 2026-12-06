import { describe, expect, it } from 'vitest';
import { describeSlotSource } from './knockout-labels';
import { InvalidKnockoutEntrantCountError } from './knockout-sizing';
import { buildKnockoutStructure } from './knockout-structure';
import type { KnockoutNode, KnockoutStructure, SlotSource } from './knockout-types';

const ENTRANT_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 16, 19, 20, 33];

function build(
  entrantCount: number,
  hasFullRanking: boolean,
  tree: 'MAIN' | 'CONSOLATION' = 'MAIN',
) {
  return buildKnockoutStructure({ tree, entrantCount, hasFullRanking });
}

function slotsOf(node: KnockoutNode): SlotSource[] {
  return [node.slot1, node.slot2];
}

function seedIndexesOf(structure: KnockoutStructure): number[] {
  const sources = [
    ...structure.nodes.flatMap(slotsOf),
    ...structure.directPlacements.map((rule) => rule.source),
  ];
  return sources.flatMap((source) => (source.kind === 'SEED' ? [source.seedIndex] : []));
}

describe.each([true, false])('knockout structure (full ranking: %s)', (hasFullRanking) => {
  it.each(ENTRANT_COUNTS)('is a well-formed topological graph for %i entrants', (entrantCount) => {
    const structure = build(entrantCount, hasFullRanking);
    const seenKeys = new Set<string>();
    const usedOutputs = new Set<string>();

    structure.nodes.forEach((node) => {
      slotsOf(node).forEach((source) => {
        if (source.kind !== 'SEED') {
          expect(seenKeys.has(source.nodeKey)).toBe(true);
          const output = `${source.kind}:${source.nodeKey}`;
          expect(usedOutputs.has(output)).toBe(false);
          usedOutputs.add(output);
        }
      });
      expect(seenKeys.has(node.key)).toBe(false);
      seenKeys.add(node.key);
    });
    expect(seedIndexesOf(structure).sort((a, b) => a - b)).toEqual(
      Array.from({ length: entrantCount }, (_, index) => index),
    );
  });

  it.each(ENTRANT_COUNTS)('keeps columns homogeneous for %i entrants', (entrantCount) => {
    const structure = build(entrantCount, hasFullRanking);
    const roundOrderByColumn = new Map<string, number>();
    structure.nodes.forEach((node) => {
      const column = `${node.groupKey}|${node.roundName}`;
      expect(roundOrderByColumn.get(column) ?? node.roundOrder).toBe(node.roundOrder);
      roundOrderByColumn.set(column, node.roundOrder);
    });
  });
});

describe('knockout structure match counts', () => {
  it.each(ENTRANT_COUNTS)('plays N-1 matches without full ranking for %i entrants', (count) => {
    expect(build(count, false).nodes).toHaveLength(count - 1);
  });

  it.each([
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 4],
    [8, 12],
    [11, 17],
  ])('plays the expected matches in full ranking for %i entrants', (count, expected) => {
    expect(build(count, true).nodes).toHaveLength(expected);
  });

  it('rejects an empty tree', () => {
    expect(() => build(0, true)).toThrow(InvalidKnockoutEntrantCountError);
  });
});

describe('knockout structure degenerate trees', () => {
  it('places a single entrant directly', () => {
    const structure = build(1, false);
    expect(structure.nodes).toEqual([]);
    expect(structure.directPlacements).toEqual([
      { source: { kind: 'SEED', seedIndex: 0 }, places: { from: 1, to: 1 } },
    ]);
  });

  it('plays a single final between two entrants', () => {
    const [final, ...others] = build(2, true).nodes;
    expect(others).toEqual([]);
    expect(final).toMatchObject({
      key: 'MAIN/R2/1',
      roundName: 'Finale',
      matchLabel: 'Finale',
      roundOrder: 0,
      winnerPlaces: { from: 1, to: 1 },
      loserPlaces: { from: 2, to: 2 },
    });
  });

  it('uses the tree name as group key for the consolation tree', () => {
    expect(build(2, false, 'CONSOLATION').nodes[0]).toMatchObject({
      tree: 'CONSOLATION',
      groupKey: 'CONSOLATION',
      groupTitle: null,
    });
  });

  it('names a three-entrant tree with one barrage and a final', () => {
    const structure = build(3, false);
    expect(structure.nodes.map((node) => [node.key, node.roundOrder])).toEqual([
      ['MAIN/B/1', 0],
      ['MAIN/R2/1', 1],
    ]);
    expect(structure.nodes[0]).toMatchObject({
      slot1: { kind: 'SEED', seedIndex: 1 },
      slot2: { kind: 'SEED', seedIndex: 2 },
      loserPlaces: { from: 3, to: 3 },
    });
    expect(structure.nodes[1]).toMatchObject({
      slot1: { kind: 'SEED', seedIndex: 0 },
      slot2: { kind: 'WINNER_OF', nodeKey: 'MAIN/B/1' },
    });
  });

  it('places a lone barrage loser directly in full ranking', () => {
    expect(build(3, true).directPlacements).toEqual([
      { source: { kind: 'LOSER_OF', nodeKey: 'MAIN/B/1' }, places: { from: 3, to: 3 } },
    ]);
  });
});

describe('knockout structure without full ranking', () => {
  it('shares the loser places of each round', () => {
    const nodes = build(8, false).nodes;
    const places = (roundName: string) =>
      nodes.filter((node) => node.roundName === roundName).map((node) => node.loserPlaces);

    expect(places('Quarts de finale')).toEqual(Array(4).fill({ from: 5, to: 8 }));
    expect(places('Demi-finales')).toEqual(Array(2).fill({ from: 3, to: 4 }));
    expect(nodes.every((node) => node.winnerPlaces === null || node.roundName === 'Finale')).toBe(
      true,
    );
  });

  it('shares the barrage loser places', () => {
    const barrages = build(11, false).nodes.filter((node) => node.roundName === 'Barrage');
    expect(barrages.map((node) => node.loserPlaces)).toEqual(Array(3).fill({ from: 9, to: 11 }));
  });
});

describe('knockout structure naming', () => {
  it('names the large rounds', () => {
    const names = (count: number) => [
      ...new Set(build(count, false).nodes.map((node) => node.roundName)),
    ];
    expect(names(32)).toEqual([
      'Seizièmes de finale',
      'Huitièmes de finale',
      'Quarts de finale',
      'Demi-finales',
      'Finale',
    ]);
    expect(build(64, false).nodes[0]).toMatchObject({
      roundName: 'Tour de 64',
      matchLabel: 'Tour de 64 · match 1',
    });
    expect(build(32, false).nodes[0]?.matchLabel).toBe('Seizième de finale 1');
    expect(build(16, false).nodes[0]?.matchLabel).toBe('Huitième de finale 1');
  });

  it('pairs the standard seeding by adjacency', () => {
    const quarters = build(8, false).nodes.slice(0, 4);
    expect(quarters.map((node) => [node.slot1, node.slot2])).toEqual(
      [
        [0, 7],
        [3, 4],
        [1, 6],
        [2, 5],
      ].map(([first, second]) => [
        { kind: 'SEED', seedIndex: first },
        { kind: 'SEED', seedIndex: second },
      ]),
    );
  });
});

describe('knockout structure for 11 entrants with full ranking (US 2.4)', () => {
  const structure = build(11, true);
  const nodesOf = (groupKey: string) =>
    structure.nodes.filter((node) => node.groupKey === groupKey);

  it('plays 3 barrages pairing the weakest seeds', () => {
    expect(nodesOf('MAIN').filter((node) => node.roundName === 'Barrage')).toHaveLength(3);
    expect(structure.nodes.slice(0, 3).map((node) => [node.slot1, node.slot2])).toEqual(
      [
        [5, 10],
        [6, 9],
        [7, 8],
      ].map(([first, second]) => [
        { kind: 'SEED', seedIndex: first },
        { kind: 'SEED', seedIndex: second },
      ]),
    );
  });

  it('exempts 5 entrants into the quarter-finals', () => {
    const quarters = nodesOf('MAIN').filter((node) => node.roundName === 'Quarts de finale');
    expect(quarters.map((node) => [node.slot1, node.slot2])).toEqual([
      [
        { kind: 'SEED', seedIndex: 0 },
        { kind: 'WINNER_OF', nodeKey: 'MAIN/B/3' },
      ],
      [
        { kind: 'SEED', seedIndex: 3 },
        { kind: 'SEED', seedIndex: 4 },
      ],
      [
        { kind: 'SEED', seedIndex: 1 },
        { kind: 'WINNER_OF', nodeKey: 'MAIN/B/2' },
      ],
      [
        { kind: 'SEED', seedIndex: 2 },
        { kind: 'WINNER_OF', nodeKey: 'MAIN/B/1' },
      ],
    ]);
    expect(quarters.map((node) => node.roundOrder)).toEqual([1, 1, 1, 1]);
  });

  it('routes barrage losers to places 9 to 11', () => {
    const losers = nodesOf('MAIN/LB');
    expect(losers.map((node) => [node.key, node.groupTitle, node.matchLabel])).toEqual([
      ['MAIN/LB/B/1', 'Places 9 à 11', 'Places 9 à 11 · Barrage 1'],
      ['MAIN/LB/R2/1', 'Places 9 à 11', 'Places 9 à 11 · Match pour la 9e place'],
    ]);
    expect(losers[0]).toMatchObject({
      slot1: { kind: 'LOSER_OF', nodeKey: 'MAIN/B/2' },
      slot2: { kind: 'LOSER_OF', nodeKey: 'MAIN/B/3' },
    });
    expect(losers[1]).toMatchObject({
      slot1: { kind: 'LOSER_OF', nodeKey: 'MAIN/B/1' },
      slot2: { kind: 'WINNER_OF', nodeKey: 'MAIN/LB/B/1' },
      winnerPlaces: { from: 9, to: 9 },
      loserPlaces: { from: 10, to: 10 },
    });
  });

  it('routes quarter-final and semi-final losers to ranking matches', () => {
    expect(nodesOf('MAIN/L8').map((node) => [node.key, node.matchLabel])).toEqual([
      ['MAIN/L8/R4/1', 'Places 5 à 8 · Demi-finale 1'],
      ['MAIN/L8/R4/2', 'Places 5 à 8 · Demi-finale 2'],
      ['MAIN/L8/R2/1', 'Places 5 à 8 · Match pour la 5e place'],
    ]);
    expect(nodesOf('MAIN/L8/L4').map((node) => node.matchLabel)).toEqual([
      'Places 7 à 8 · Match pour la 7e place',
    ]);
    expect(nodesOf('MAIN/L4').map((node) => node.matchLabel)).toEqual([
      'Places 3 à 4 · Match pour la 3e place',
    ]);
  });
});

describe('describeSlotSource', () => {
  const structure = build(11, true);

  it('describes sources', () => {
    expect(describeSlotSource(structure, { kind: 'SEED', seedIndex: 0 })).toBeNull();
    expect(describeSlotSource(structure, { kind: 'LOSER_OF', nodeKey: 'MAIN/B/1' })).toBe(
      'Perdant Barrage 1',
    );
    expect(describeSlotSource(structure, { kind: 'WINNER_OF', nodeKey: 'MAIN/R8/3' })).toBe(
      'Vainqueur Quart de finale 3',
    );
  });

  it('rejects an unknown node', () => {
    expect(() => describeSlotSource(structure, { kind: 'WINNER_OF', nodeKey: 'nope' })).toThrow(
      'Unknown knockout node nope',
    );
  });
});

import {
  matchLabelOf,
  pairLabelOf,
  placesTitleOf,
  roundNameOf,
  withGroupTitle,
} from './knockout-labels';
import { computeKnockoutSizing, isPowerOfTwo, standardSeedOrder } from './knockout-sizing';
import type {
  KnockoutNode,
  KnockoutPlacementRule,
  KnockoutStructure,
  KnockoutTreeName,
  PlaceRange,
  SlotSource,
} from './knockout-types';

export interface BuildKnockoutStructureInput {
  readonly tree: KnockoutTreeName;
  readonly entrantCount: number;
  readonly hasFullRanking: boolean;
}

interface BuildContext {
  readonly tree: KnockoutTreeName;
  readonly hasFullRanking: boolean;
}

interface Group {
  readonly sources: readonly SlotSource[];
  readonly groupKey: string;
  readonly groupTitle: string | null;
  readonly startRank: number;
  readonly isRoot: boolean;
}

interface Draft {
  readonly nodes: readonly KnockoutNode[];
  readonly directPlacements: readonly KnockoutPlacementRule[];
}

interface NodeSpec {
  readonly key: string;
  readonly roundName: string;
  readonly matchLabel: string;
  readonly roundOrder: number;
  readonly position: number;
  readonly slot1: SlotSource;
  readonly slot2: SlotSource;
  readonly winnerPlaces: PlaceRange | null;
  readonly loserPlaces: PlaceRange | null;
}

const EMPTY_DRAFT: Draft = { nodes: [], directPlacements: [] };

function concatDrafts(...drafts: readonly Draft[]): Draft {
  return {
    nodes: drafts.flatMap((draft) => draft.nodes),
    directPlacements: drafts.flatMap((draft) => draft.directPlacements),
  };
}

/**
 * Construit l'arbre d'un groupe d'engagés : barrages éventuels, tours à élimination directe et,
 * en tableau intégral, sous-groupes de classement des perdants (récursivement).
 */
export function buildKnockoutStructure(input: BuildKnockoutStructureInput): KnockoutStructure {
  computeKnockoutSizing(input.entrantCount);
  const draft = buildGroup(
    { tree: input.tree, hasFullRanking: input.hasFullRanking },
    {
      sources: Array.from({ length: input.entrantCount }, (_, seedIndex) => ({
        kind: 'SEED' as const,
        seedIndex,
      })),
      groupKey: input.tree,
      groupTitle: null,
      startRank: 1,
      isRoot: true,
    },
  );
  return {
    tree: input.tree,
    entrantCount: input.entrantCount,
    hasFullRanking: input.hasFullRanking,
    nodes: draft.nodes,
    directPlacements: draft.directPlacements,
  };
}

function buildGroup(context: BuildContext, group: Group): Draft {
  const size = group.sources.length;
  if (size === 1) {
    const places = { from: group.startRank, to: group.startRank };
    return { nodes: [], directPlacements: [{ source: group.sources[0] as SlotSource, places }] };
  }
  if (!isPowerOfTwo(size)) {
    return buildBarrageGroup(context, group);
  }
  const shouldReorder = group.isRoot && size >= 4;
  const sources = shouldReorder ? orderByStandardSeeding(group.sources) : group.sources;
  return buildRounds(context, { ...group, sources }, 0);
}

function orderByStandardSeeding(sources: readonly SlotSource[]): SlotSource[] {
  return standardSeedOrder(sources.length).map((seed) => sources[seed - 1] as SlotSource);
}

function createNode(context: BuildContext, group: Group, spec: NodeSpec): KnockoutNode {
  return {
    ...spec,
    tree: context.tree,
    groupKey: group.groupKey,
    groupTitle: group.groupTitle,
    matchLabel: withGroupTitle(group.groupTitle, spec.matchLabel),
  };
}

function buildRounds(context: BuildContext, group: Group, roundOrder: number): Draft {
  const size = group.sources.length;
  if (size === 2) {
    return { nodes: [buildPairNode(context, group, roundOrder)], directPlacements: [] };
  }
  const roundNodes = Array.from({ length: size / 2 }, (_, index) =>
    buildRoundNode(context, group, roundOrder, index),
  );
  const winnerGroup: Group = {
    ...group,
    sources: roundNodes.map((node) => winnerOf(node)),
  };
  const loserDraft = context.hasFullRanking
    ? buildGroup(context, buildLoserGroup(group, size, roundNodes.map(loserOf)))
    : EMPTY_DRAFT;
  return concatDrafts(
    { nodes: roundNodes, directPlacements: [] },
    loserDraft,
    buildRounds(context, winnerGroup, roundOrder + 1),
  );
}

function winnerOf(node: KnockoutNode): SlotSource {
  return { kind: 'WINNER_OF', nodeKey: node.key };
}

function loserOf(node: KnockoutNode): SlotSource {
  return { kind: 'LOSER_OF', nodeKey: node.key };
}

function buildLoserGroup(
  parent: Group,
  roundPlayerCount: number,
  sources: readonly SlotSource[],
): Group {
  const startRank = parent.startRank + roundPlayerCount / 2;
  return {
    sources,
    groupKey: `${parent.groupKey}/L${roundPlayerCount}`,
    groupTitle: placesTitleOf(startRank, startRank + sources.length - 1),
    startRank,
    isRoot: false,
  };
}

function buildPairNode(context: BuildContext, group: Group, roundOrder: number): KnockoutNode {
  const label = pairLabelOf(group.startRank);
  return createNode(context, group, {
    key: `${group.groupKey}/R2/1`,
    roundName: label,
    matchLabel: label,
    roundOrder,
    position: 1,
    slot1: group.sources[0] as SlotSource,
    slot2: group.sources[1] as SlotSource,
    winnerPlaces: { from: group.startRank, to: group.startRank },
    loserPlaces: { from: group.startRank + 1, to: group.startRank + 1 },
  });
}

function buildRoundNode(
  context: BuildContext,
  group: Group,
  roundOrder: number,
  index: number,
): KnockoutNode {
  const size = group.sources.length;
  const loserPlaces = context.hasFullRanking
    ? null
    : { from: group.startRank + size / 2, to: group.startRank + size - 1 };
  return createNode(context, group, {
    key: `${group.groupKey}/R${size}/${index + 1}`,
    roundName: roundNameOf(size),
    matchLabel: matchLabelOf(size, index + 1),
    roundOrder,
    position: index + 1,
    slot1: group.sources[2 * index] as SlotSource,
    slot2: group.sources[2 * index + 1] as SlotSource,
    winnerPlaces: null,
    loserPlaces,
  });
}

function buildBarrageGroup(context: BuildContext, group: Group): Draft {
  const size = group.sources.length;
  const { bracketSize, barrageCount, exemptCount } = computeKnockoutSizing(size);
  const barrages = Array.from({ length: barrageCount }, (_, index) =>
    buildBarrageNode(context, group, exemptCount, index),
  );
  const bracketSources = standardSeedOrder(bracketSize).map((seed) =>
    seed <= exemptCount
      ? (group.sources[seed - 1] as SlotSource)
      : winnerOf(barrages[seed - exemptCount - 1] as KnockoutNode),
  );
  const loserStartRank = group.startRank + bracketSize;
  const loserDraft = context.hasFullRanking
    ? buildGroup(context, {
        sources: barrages.map(loserOf),
        groupKey: `${group.groupKey}/LB`,
        groupTitle: placesTitleOf(loserStartRank, loserStartRank + barrageCount - 1),
        startRank: loserStartRank,
        isRoot: false,
      })
    : EMPTY_DRAFT;
  return concatDrafts(
    { nodes: barrages, directPlacements: [] },
    loserDraft,
    buildRounds(context, { ...group, sources: bracketSources }, 1),
  );
}

function buildBarrageNode(
  context: BuildContext,
  group: Group,
  exemptCount: number,
  index: number,
): KnockoutNode {
  const size = group.sources.length;
  const loserPlaces = context.hasFullRanking
    ? null
    : {
        from: group.startRank + computeKnockoutSizing(size).bracketSize,
        to: group.startRank + size - 1,
      };
  return createNode(context, group, {
    key: `${group.groupKey}/B/${index + 1}`,
    roundName: 'Barrage',
    matchLabel: `Barrage ${index + 1}`,
    roundOrder: 0,
    position: index + 1,
    slot1: group.sources[exemptCount + index] as SlotSource,
    slot2: group.sources[size - 1 - index] as SlotSource,
    winnerPlaces: null,
    loserPlaces,
  });
}

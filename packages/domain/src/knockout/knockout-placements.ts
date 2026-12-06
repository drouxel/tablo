import { resolveSourcePlayerId } from './knockout-resolution';
import type {
  KnockoutPlacement,
  KnockoutStructure,
  PlaceRange,
  ResolvedKnockoutNode,
} from './knockout-types';

/** Places déjà décidées (matchs terminés et placements directs) ; aucune place provisoire. */
export function computeKnockoutPlacements(
  structure: KnockoutStructure,
  seededPlayerIds: readonly string[],
  resolved: readonly ResolvedKnockoutNode[],
): KnockoutPlacement[] {
  const resolvedByKey = new Map(resolved.map((node) => [node.key, node]));
  const fromMatches = structure.nodes.flatMap((node) => {
    const outcome = resolvedByKey.get(node.key)?.outcome ?? null;
    return outcome === null
      ? []
      : [
          toPlacement(outcome.winnerId, node.winnerPlaces),
          toPlacement(outcome.loserId, node.loserPlaces),
        ];
  });
  const fromDirect = structure.directPlacements.map((rule) =>
    toPlacement(resolveSourcePlayerId(rule.source, seededPlayerIds, resolvedByKey), rule.places),
  );
  return [...fromMatches, ...fromDirect]
    .filter((placement): placement is KnockoutPlacement => placement !== null)
    .sort(
      (first, second) =>
        first.places.from - second.places.from || first.places.to - second.places.to,
    );
}

function toPlacement(playerId: string | null, places: PlaceRange | null): KnockoutPlacement | null {
  return playerId === null || places === null ? null : { playerId, places, isFinal: true };
}

import type { LiveView } from '@tablo/contracts';

function listTableMatches(view: LiveView): { matchId: string; sentence: string }[] {
  return view.tables.flatMap((table) =>
    table.match !== null && table.match.status === 'EN_COURS'
      ? [
          {
            matchId: table.match.matchId,
            sentence: `Table ${table.number} : ${table.match.player1.displayName} contre ${table.match.player2.displayName}`,
          },
        ]
      : [],
  );
}

/** Phrase annonçant les matchs apparus sur une table entre deux instantanés ; vide s'il n'y en a pas. */
export function describeNewCalls(previousView: LiveView | null, nextView: LiveView): string {
  if (previousView === null) {
    return '';
  }
  const knownMatchIds = new Set(listTableMatches(previousView).map((match) => match.matchId));
  return listTableMatches(nextView)
    .filter((match) => !knownMatchIds.has(match.matchId))
    .map((match) => match.sentence)
    .join('. ');
}

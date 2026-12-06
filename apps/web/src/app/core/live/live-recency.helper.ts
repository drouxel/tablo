import {
  LIVE_RECENT_CALL_DURATION_MILLISECONDS,
  type LiveMatch,
  type LiveTable,
} from '@tablo/contracts';

/** Écart entre l'horloge du serveur et celle du client, à ajouter à `Date.now()` côté client. */
export function computeServerClockOffset(
  generatedAt: string,
  clientNowMilliseconds: number,
): number {
  return Date.parse(generatedAt) - clientNowMilliseconds;
}

function computeRemainingHighlightMilliseconds(
  match: LiveMatch,
  serverNowMilliseconds: number,
): number {
  if (match.status !== 'EN_COURS' || match.startedAt === null) {
    return 0;
  }
  const elapsed = serverNowMilliseconds - Date.parse(match.startedAt);
  return Math.max(0, LIVE_RECENT_CALL_DURATION_MILLISECONDS - elapsed);
}

/** Vrai quand le match est en cours depuis moins de la durée de mise en évidence, côté serveur. */
export function isRecentCall(match: LiveMatch, serverNowMilliseconds: number): boolean {
  return computeRemainingHighlightMilliseconds(match, serverNowMilliseconds) > 0;
}

/** Identifiants des matchs de table encore mis en évidence comme nouveaux appels. */
export function findRecentCallMatchIds(
  tables: readonly LiveTable[],
  serverNowMilliseconds: number,
): ReadonlySet<string> {
  const recentMatchIds = new Set<string>();
  for (const table of tables) {
    if (table.match !== null && isRecentCall(table.match, serverNowMilliseconds)) {
      recentMatchIds.add(table.match.matchId);
    }
  }
  return recentMatchIds;
}

/** Délai avant que la prochaine mise en évidence s'éteigne, ou null s'il n'y en a aucune. */
export function computeNextHighlightExpiryDelay(
  tables: readonly LiveTable[],
  serverNowMilliseconds: number,
): number | null {
  const remainingDurations = tables
    .map((table) =>
      table.match === null
        ? 0
        : computeRemainingHighlightMilliseconds(table.match, serverNowMilliseconds),
    )
    .filter((remaining) => remaining > 0);
  return remainingDurations.length === 0 ? null : Math.min(...remainingDurations);
}

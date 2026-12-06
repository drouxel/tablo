import type { RoomMatch, RoomTable } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import {
  abbreviateDisplayName,
  formatClockTime,
  formatElapsedTime,
  formatSetPoints,
  formatSetsScore,
  listMatchSets,
} from '../../../core/room/match-format.helper';

export type TableCardTone = 'free' | 'live' | 'review';

export interface TableCardView {
  readonly tableNumber: number;
  readonly label: string;
  readonly tone: TableCardTone;
  readonly statusLabel: string;
  readonly matchId: string | null;
  readonly player1Name: string;
  readonly player2Name: string;
  readonly calledAtLabel: string | null;
  readonly elapsedLabel: string | null;
  readonly setsLabel: string | null;
  readonly scoreLabel: string | null;
  readonly ariaLabel: string;
}

const FREE_STATUS_LABEL = 'LIBRE';

/** Prépare l'affichage de chaque table : libre, match en cours (appel, durée) ou score à valider. */
export function buildTableCards(
  tables: readonly RoomTable[],
  now: Date,
  timeZone?: string,
): TableCardView[] {
  return tables.map((table) =>
    table.match === null ? buildFreeCard(table) : buildMatchCard(table, table.match, now, timeZone),
  );
}

function buildFreeCard(table: RoomTable): TableCardView {
  const label = formatTableLabel(table.number);
  return {
    tableNumber: table.number,
    label,
    tone: 'free',
    statusLabel: FREE_STATUS_LABEL,
    matchId: null,
    player1Name: '',
    player2Name: '',
    calledAtLabel: null,
    elapsedLabel: null,
    setsLabel: null,
    scoreLabel: null,
    ariaLabel: `Table ${table.number}, libre`,
  };
}

function buildMatchCard(
  table: RoomTable,
  match: RoomMatch,
  now: Date,
  timeZone: string | undefined,
): TableCardView {
  const isUnderReview = match.status === 'A_VALIDER';
  const sets = listMatchSets(match);
  const referenceInstant = isUnderReview ? match.submittedAt : match.startedAt;
  return {
    tableNumber: table.number,
    label: formatTableLabel(table.number),
    tone: isUnderReview ? 'review' : 'live',
    statusLabel: isUnderReview ? 'À VALIDER' : 'EN COURS',
    matchId: match.matchId,
    player1Name: abbreviateDisplayName(match.player1.displayName),
    player2Name: abbreviateDisplayName(match.player2.displayName),
    calledAtLabel:
      match.startedAt === null ? null : `appelé à ${formatClockTime(match.startedAt, timeZone)}`,
    elapsedLabel: referenceInstant === null ? null : formatElapsedTime(referenceInstant, now),
    setsLabel: isUnderReview && sets.length > 0 ? formatSetPoints(sets) : null,
    scoreLabel: isUnderReview && sets.length > 0 ? formatSetsScore(sets) : null,
    ariaLabel: describeCard(table.number, match, isUnderReview),
  };
}

function describeCard(tableNumber: number, match: RoomMatch, isUnderReview: boolean): string {
  const players = `${match.player1.displayName} contre ${match.player2.displayName}`;
  const state = isUnderReview ? 'score à valider' : 'en cours';
  return `Table ${tableNumber}, ${state}, ${players}. Ouvrir le match.`;
}

import type { Player } from '@tablo/contracts';
import { buildMatchAccessUrl } from '@tablo/domain';
import {
  type SheetMatchSource,
  buildSetNumbers,
  describeSheetBracket,
  formatSheetPlayerName,
} from '../../../core/room/match-sheet.helper';
import { type QrSvgPath, buildQrSvgPath } from '../qr-codes/qr-svg.helper';

export interface MatchSheetView {
  readonly matchId: string;
  readonly tournamentName: string;
  readonly bracketLabel: string;
  readonly tableNumber: number | null;
  readonly player1Name: string;
  readonly player2Name: string;
  readonly setNumbers: readonly number[];
  readonly qr: QrSvgPath | null;
  readonly accessUrl: string | null;
}

export interface MatchSheetContext {
  readonly tournamentId: string;
  readonly tournamentName: string;
  readonly scoreEntryMode: 'QR_CODE' | 'PAPER_SHEET' | 'HYBRID';
  readonly publicBaseUrl: string;
}

/** Prépare une feuille par match ; le QR code individuel n'existe qu'en mode hybride. */
export function buildMatchSheetViews(
  context: MatchSheetContext,
  sources: readonly SheetMatchSource[],
  playersById: ReadonlyMap<string, Player>,
): MatchSheetView[] {
  return sources.map((source) => buildMatchSheetView(context, source, playersById));
}

function buildMatchSheetView(
  context: MatchSheetContext,
  source: SheetMatchSource,
  playersById: ReadonlyMap<string, Player>,
): MatchSheetView {
  const accessUrl =
    context.scoreEntryMode === 'HYBRID'
      ? buildMatchAccessUrl({
          publicBaseUrl: context.publicBaseUrl,
          tournamentId: context.tournamentId,
          matchId: source.matchId,
        })
      : null;
  const nameOf = (player: SheetMatchSource['player1']): string =>
    formatSheetPlayerName(playersById.get(player.id) ?? null, player.displayName);
  return {
    matchId: source.matchId,
    tournamentName: context.tournamentName,
    bracketLabel: describeSheetBracket(source.bracketName, source.poolName),
    tableNumber: source.tableNumber,
    player1Name: nameOf(source.player1),
    player2Name: nameOf(source.player2),
    setNumbers: buildSetNumbers(source.setsToWin ?? 0),
    qr: accessUrl === null ? null : buildQrSvgPath(accessUrl),
    accessUrl,
  };
}

/** Décrit les matchs demandés mais introuvables : ni à appeler, ni en cours. */
export function describeMissingMatches(missingCount: number): string | null {
  if (missingCount === 0) {
    return null;
  }
  return missingCount === 1
    ? "1 match demandé est introuvable : il n'est plus à appeler ni sur une table."
    : `${missingCount} matchs demandés sont introuvables : ils ne sont plus à appeler ni sur une table.`;
}

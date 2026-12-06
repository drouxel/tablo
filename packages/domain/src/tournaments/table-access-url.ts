const PUBLIC_BASE_URL_PATTERN = /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i;

/** Retourne l'URL de base sans barre oblique finale, ou `null` si ce n'est pas une URL http(s) valide. */
export function normalizePublicBaseUrl(value: string): string | null {
  const trimmedValue = value.trim();
  if (!PUBLIC_BASE_URL_PATTERN.test(trimmedValue)) {
    return null;
  }
  return removeTrailingSlashes(trimmedValue);
}

export interface TableAccessUrlParts {
  readonly publicBaseUrl: string;
  readonly tournamentId: string;
  readonly tableNumber: number;
}

/** Construit l'URL encodée dans le QR code d'une table : `{base}/t/{tournamentId}/table/{numéro}`. */
export function buildTableAccessUrl(parts: TableAccessUrlParts): string {
  const baseUrl = removeTrailingSlashes(parts.publicBaseUrl);
  return `${baseUrl}/t/${parts.tournamentId}/table/${parts.tableNumber}`;
}

function removeTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') {
    end -= 1;
  }
  return value.slice(0, end);
}

export interface MatchAccessUrlParts {
  readonly publicBaseUrl: string;
  readonly tournamentId: string;
  readonly matchId: string;
}

/** Construit l'URL encodée dans le QR code individuel d'une feuille de match : `{base}/t/{tournamentId}/match/{matchId}`. */
export function buildMatchAccessUrl(parts: MatchAccessUrlParts): string {
  return `${removeTrailingSlashes(parts.publicBaseUrl)}/t/${parts.tournamentId}/match/${parts.matchId}`;
}

const PLACEHOLDER_ORIGIN = 'http://tablo.invalid';
const LOGIN_SEGMENT = 'login';

export interface AdminRequestTarget {
  readonly tournamentId: string;
}

/** Reconnaît les URL `/api/t/:id/admin/**` hors connexion et retourne le tournoi visé. */
export function parseAdminRequestUrl(url: string): AdminRequestTarget | null {
  const [apiSegment, tournamentSegment, tournamentId, adminSegment, firstAdminSegment] = new URL(
    url,
    PLACEHOLDER_ORIGIN,
  ).pathname
    .split('/')
    .filter((segment) => segment.length > 0);
  const isAdminPath =
    apiSegment === 'api' &&
    tournamentSegment === 't' &&
    tournamentId !== undefined &&
    adminSegment === 'admin' &&
    firstAdminSegment !== undefined &&
    firstAdminSegment !== LOGIN_SEGMENT;
  return isAdminPath ? { tournamentId } : null;
}

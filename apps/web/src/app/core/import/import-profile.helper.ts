import type { FullNameOrder, ImportColumnRole } from '@tablo/domain';
import { IMPORT_ROLE_OPTIONS } from './import-column-roles.helper';
import type { StoredBracketChoices } from './import-bracket-choices.helper';

const PROFILE_KEY_PREFIX = 'tablo.import-profile.';
const FULL_NAME_ORDERS: readonly FullNameOrder[] = ['FIRST_THEN_LAST', 'LAST_THEN_FIRST'];

/** Correspondance de colonnes mémorisée pour un format de fichier (les coordonnées n'y figurent jamais). */
export interface ImportProfile {
  readonly columnRoles: readonly ImportColumnRole[];
  readonly fullNameOrder: FullNameOrder;
  readonly bracketChoices: StoredBracketChoices;
}

export type ImportProfileStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function buildProfileStorageKey(headerSignature: string): string {
  return `${PROFILE_KEY_PREFIX}${headerSignature}`;
}

/** Stockage du navigateur, `null` s'il est indisponible. */
export function resolveBrowserStorage(): ImportProfileStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Lit le profil d'une signature ; stockage absent, JSON corrompu ou forme inattendue : `null`. */
export function loadImportProfile(
  storage: ImportProfileStorage | null,
  headerSignature: string,
): ImportProfile | null {
  try {
    const rawProfile = storage?.getItem(buildProfileStorageKey(headerSignature)) ?? null;
    return rawProfile === null ? null : parseImportProfile(JSON.parse(rawProfile));
  } catch {
    return null;
  }
}

/** Enregistre le profil ; un stockage plein ou refusé est ignoré. */
export function saveImportProfile(
  storage: ImportProfileStorage | null,
  headerSignature: string,
  profile: ImportProfile,
): void {
  try {
    storage?.setItem(buildProfileStorageKey(headerSignature), JSON.stringify(profile));
  } catch {
    return;
  }
}

function parseImportProfile(value: unknown): ImportProfile | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const { columnRoles, fullNameOrder, bracketChoices } = value as Record<string, unknown>;
  if (
    !Array.isArray(columnRoles) ||
    !columnRoles.every(isColumnRole) ||
    !isFullNameOrder(fullNameOrder) ||
    !isStoredChoices(bracketChoices)
  ) {
    return null;
  }
  return { columnRoles, fullNameOrder, bracketChoices };
}

function isColumnRole(value: unknown): value is ImportColumnRole {
  return IMPORT_ROLE_OPTIONS.some((option) => option.role === value);
}

function isStoredChoices(value: unknown): value is StoredBracketChoices {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((choice) => choice === null || typeof choice === 'string')
  );
}

function isFullNameOrder(value: unknown): value is FullNameOrder {
  return FULL_NAME_ORDERS.some((order) => order === value);
}

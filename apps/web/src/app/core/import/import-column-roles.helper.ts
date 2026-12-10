import type { DelimitedTable, DelimiterCharacter, ImportColumnRole } from '@tablo/domain';

export interface ImportRoleOption {
  readonly role: ImportColumnRole;
  readonly label: string;
}

export const IMPORT_ROLE_OPTIONS: readonly ImportRoleOption[] = [
  { role: 'LAST_NAME', label: 'Nom' },
  { role: 'FIRST_NAME', label: 'Prénom' },
  { role: 'FULL_NAME', label: 'Nom complet' },
  { role: 'RATING', label: 'Niveau' },
  { role: 'BRACKETS', label: 'Tableau(x)' },
  { role: 'IGNORED', label: 'Ignorer' },
];

const DELIMITER_LABELS: Readonly<Record<DelimiterCharacter, string>> = {
  ',': 'virgule',
  ';': 'point-virgule',
  '\t': 'tabulation',
};

const SAMPLE_VALUE_COUNT = 3;

export interface ImportColumnView {
  readonly index: number;
  readonly title: string;
  readonly samples: readonly string[];
}

export function describeDelimiter(delimiter: DelimiterCharacter): string {
  return DELIMITER_LABELS[delimiter];
}

export function countColumns(table: DelimitedTable): number {
  return table.records.reduce((count, record) => Math.max(count, record.cells.length), 0);
}

/** Enregistrements de données : l'en-tête éventuel est exclu. */
export function selectDataRecords(
  table: DelimitedTable,
  hasHeaderRow: boolean,
): DelimitedTable['records'] {
  return hasHeaderRow ? table.records.slice(1) : table.records;
}

export function readHeaderCells(table: DelimitedTable, hasHeaderRow: boolean): readonly string[] {
  return hasHeaderRow ? (table.records[0]?.cells ?? []) : [];
}

/** Décrit chaque colonne : titre (ou « Colonne N ») et premières valeurs distinctes non vides. */
export function describeColumns(table: DelimitedTable, hasHeaderRow: boolean): ImportColumnView[] {
  const headerCells = readHeaderCells(table, hasHeaderRow);
  const dataRecords = selectDataRecords(table, hasHeaderRow);
  return Array.from({ length: countColumns(table) }, (_, index) => ({
    index,
    title: (headerCells[index] ?? '').trim() || `Colonne ${index + 1}`,
    samples: pickSamples(dataRecords, index),
  }));
}

function pickSamples(records: DelimitedTable['records'], columnIndex: number): string[] {
  const samples = new Set<string>();
  for (const record of records) {
    const value = (record.cells[columnIndex] ?? '').trim();
    if (value !== '') {
      samples.add(value);
    }
    if (samples.size === SAMPLE_VALUE_COUNT) {
      break;
    }
  }
  return [...samples];
}

/** Message d'erreur français si la correspondance des colonnes est inutilisable, `null` sinon. */
export function validateColumnRoles(roles: readonly ImportColumnRole[]): string | null {
  const duplicated = IMPORT_ROLE_OPTIONS.find(
    (option) =>
      option.role !== 'IGNORED' && roles.filter((role) => role === option.role).length > 1,
  );
  if (duplicated !== undefined) {
    return `Une seule colonne peut être « ${duplicated.label} » : choisissez « Ignorer » pour les autres.`;
  }
  const hasFullName = roles.includes('FULL_NAME');
  if (hasFullName && (roles.includes('LAST_NAME') || roles.includes('FIRST_NAME'))) {
    return 'Choisissez soit une colonne « Nom complet », soit une colonne « Nom » et une colonne « Prénom ».';
  }
  const hasSeparateNames = roles.includes('LAST_NAME') && roles.includes('FIRST_NAME');
  return hasFullName || hasSeparateNames
    ? null
    : 'Indiquez la colonne du nom et celle du prénom, ou une colonne « Nom complet ».';
}

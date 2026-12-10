import type { BracketValueGroup, DelimitedTable, ImportColumnRole } from './form-import-types';
import { splitBracketCell } from './bracket-values';
import { normalizeImportKey } from './import-key';
import { areKeysClose } from './key-proximity';

interface ValueStatistics {
  readonly cellKeySets: ReadonlySet<string>[];
  readonly cellCountByKey: ReadonlyMap<string, number>;
  readonly occurrencesByKey: ReadonlyMap<string, Map<string, number>>;
}

/** Regroupe les valeurs de la colonne « tableau » qui désignent le même tableau et propose un tableau existant. */
export function groupBracketValues(
  table: DelimitedTable,
  hasHeaderRow: boolean,
  columnRoles: readonly ImportColumnRole[],
  existingBracketNames: readonly string[],
): BracketValueGroup[] {
  const columnIndex = columnRoles.indexOf('BRACKETS');
  if (columnIndex < 0) {
    return [];
  }
  const records = table.records.slice(hasHeaderRow ? 1 : 0);
  const statistics = collectStatistics(records.map((record) => record.cells[columnIndex] ?? ''));
  return clusterKeys(statistics)
    .map((keys) => toGroup(keys, statistics, existingBracketNames))
    .sort((first, second) => second.cellCount - first.cellCount);
}

function collectStatistics(cells: readonly string[]): ValueStatistics {
  const cellKeySets: Set<string>[] = [];
  const cellCountByKey = new Map<string, number>();
  const occurrencesByKey = new Map<string, Map<string, number>>();
  for (const cell of cells) {
    const keys = new Set<string>();
    for (const value of splitBracketCell(cell)) {
      const key = normalizeImportKey(value);
      if (key.length > 0) {
        keys.add(key);
        const occurrences = occurrencesByKey.get(key) ?? new Map<string, number>();
        occurrences.set(value, (occurrences.get(value) ?? 0) + 1);
        occurrencesByKey.set(key, occurrences);
      }
    }
    keys.forEach((key) => cellCountByKey.set(key, (cellCountByKey.get(key) ?? 0) + 1));
    cellKeySets.push(keys);
  }
  return { cellKeySets, cellCountByKey, occurrencesByKey };
}

function clusterKeys(statistics: ValueStatistics): string[][] {
  const keysByFrequency = [...statistics.cellCountByKey.keys()].sort(
    (first, second) =>
      (statistics.cellCountByKey.get(second) ?? 0) - (statistics.cellCountByKey.get(first) ?? 0),
  );
  const clusters: string[][] = [];
  for (const key of keysByFrequency) {
    const cluster = clusters.find((candidate) => areKeysClose(candidate[0] ?? '', key));
    if (cluster === undefined) {
      clusters.push([key]);
    } else {
      cluster.push(key);
    }
  }
  return clusters;
}

function toGroup(
  memberKeys: readonly string[],
  statistics: ValueStatistics,
  existingBracketNames: readonly string[],
): BracketValueGroup {
  const occurrences = new Map<string, number>();
  for (const key of memberKeys) {
    statistics.occurrencesByKey.get(key)?.forEach((count, value) => {
      occurrences.set(value, (occurrences.get(value) ?? 0) + count);
    });
  }
  const rawValues = [...occurrences.keys()].sort(
    (first, second) => (occurrences.get(second) ?? 0) - (occurrences.get(first) ?? 0),
  );
  return {
    key: memberKeys[0] ?? '',
    label: rawValues[0] ?? '',
    memberKeys,
    rawValues,
    cellCount: statistics.cellKeySets.filter((keys) => memberKeys.some((key) => keys.has(key)))
      .length,
    suggestedBracketName: suggestBracketName(memberKeys, existingBracketNames),
  };
}

function suggestBracketName(
  memberKeys: readonly string[],
  existingBracketNames: readonly string[],
): string | null {
  const keyedNames = existingBracketNames.map((name) => ({ name, key: normalizeImportKey(name) }));
  const exactMatch = keyedNames.find(({ key }) => memberKeys.includes(key));
  const closeMatch = keyedNames.find(({ key }) =>
    memberKeys.some((memberKey) => areKeysClose(memberKey, key)),
  );
  return (exactMatch ?? closeMatch)?.name ?? null;
}

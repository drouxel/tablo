const SHORT_KEY_LENGTH = 4;
const MEDIUM_KEY_LENGTH = 8;

/** Distance de Damerau-Levenshtein (substitution, insertion, suppression, transposition de deux lettres adjacentes). */
export function computeEditDistance(first: string, second: string): number {
  const rows: number[][] = [];
  for (let row = 0; row <= first.length; row += 1) {
    rows.push([row, ...new Array<number>(second.length).fill(0)]);
  }
  for (let column = 0; column <= second.length; column += 1) {
    (rows[0] as number[])[column] = column;
  }
  for (let row = 1; row <= first.length; row += 1) {
    for (let column = 1; column <= second.length; column += 1) {
      rows[row]![column] = computeCellDistance(rows, first, second, row, column);
    }
  }
  return rows[first.length]![second.length]!;
}

function computeCellDistance(
  rows: readonly (readonly number[])[],
  first: string,
  second: string,
  row: number,
  column: number,
): number {
  const cost = first[row - 1] === second[column - 1] ? 0 : 1;
  let distance = Math.min(
    rows[row - 1]![column]! + 1,
    rows[row]![column - 1]! + 1,
    rows[row - 1]![column - 1]! + cost,
  );
  if (
    row > 1 &&
    column > 1 &&
    first[row - 1] === second[column - 2] &&
    first[row - 2] === second[column - 1]
  ) {
    distance = Math.min(distance, rows[row - 2]![column - 2]! + 1);
  }
  return distance;
}

function allowedDistance(shorterLength: number): number {
  if (shorterLength <= SHORT_KEY_LENGTH) {
    return 0;
  }
  return shorterLength <= MEDIUM_KEY_LENGTH ? 1 : 2;
}

/** Deux clés normalisées désignent probablement la même chose : identiques, ou à faute de frappe près selon leur longueur. */
export function areKeysClose(first: string, second: string): boolean {
  const shorterLength = Math.min(first.length, second.length);
  return computeEditDistance(first, second) <= allowedDistance(shorterLength);
}

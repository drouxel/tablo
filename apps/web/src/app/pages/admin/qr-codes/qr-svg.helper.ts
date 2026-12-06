import { encode } from 'uqr';

const QUIET_ZONE_MODULES = 4;

export interface QrSvgPath {
  readonly viewBoxSize: number;
  readonly pathData: string;
}

interface DarkRun {
  readonly start: number;
  readonly length: number;
}

/** Encode un texte en QR code de niveau de correction M et retourne le tracé SVG de ses modules sombres. */
export function buildQrSvgPath(content: string): QrSvgPath {
  const { data, size } = encode(content, { ecc: 'M', border: QUIET_ZONE_MODULES });
  const pathData = data
    .flatMap((row, rowIndex) =>
      findDarkRuns(row).map(({ start, length }) => `M${start} ${rowIndex}h${length}v1h-${length}z`),
    )
    .join('');
  return { viewBoxSize: size, pathData };
}

function findDarkRuns(row: readonly boolean[]): DarkRun[] {
  const runs: DarkRun[] = [];
  let runStart: number | null = null;
  [...row, false].forEach((isDark, columnIndex) => {
    if (isDark && runStart === null) {
      runStart = columnIndex;
    } else if (!isDark && runStart !== null) {
      runs.push({ start: runStart, length: columnIndex - runStart });
      runStart = null;
    }
  });
  return runs;
}

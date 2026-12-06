import { describe, expect, it } from 'vitest';
import { buildQrSvgPath } from './qr-svg.helper';

describe('buildQrSvgPath', () => {
  it('draws a square QR code with a four-module quiet zone', () => {
    const { viewBoxSize, pathData } = buildQrSvgPath('http://192.168.1.50:3000/t/x/table/4');

    expect(viewBoxSize).toBeGreaterThanOrEqual(21 + 8);
    expect(pathData.startsWith('M')).toBe(true);
    expect(pathData).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
  });

  it('keeps every dark module inside the quiet zone', () => {
    const { viewBoxSize, pathData } = buildQrSvgPath('abc');
    const runs = [...pathData.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((match) => ({
      column: Number(match[1]),
      row: Number(match[2]),
      length: Number(match[3]),
    }));

    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) {
      expect(run.column).toBeGreaterThanOrEqual(4);
      expect(run.row).toBeGreaterThanOrEqual(4);
      expect(run.column + run.length).toBeLessThanOrEqual(viewBoxSize - 4);
      expect(run.row).toBeLessThan(viewBoxSize - 4);
    }
  });

  it('encodes different contents differently', () => {
    expect(buildQrSvgPath('table/1').pathData).not.toBe(buildQrSvgPath('table/2').pathData);
  });
});

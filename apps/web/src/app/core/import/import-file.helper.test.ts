import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, readImportFile } from './import-file.helper';

const WINDOWS_1252_BYTES = new Uint8Array([
  0x4d, 0x75, 0x6c, 0x6c, 0x65, 0x72, 0x3b, 0x4a, 0xe9, 0x72, 0xf4, 0x6d, 0x65,
]);

describe('decodeCsvBytes', () => {
  it('reads valid UTF-8 and drops the byte order mark', () => {
    const bytes = new TextEncoder().encode('\uFEFFMüller;Jérôme');

    expect(decodeCsvBytes(bytes.buffer)).toBe('Müller;Jérôme');
  });

  it('falls back to windows-1252 for French spreadsheet exports', () => {
    expect(decodeCsvBytes(WINDOWS_1252_BYTES.buffer)).toBe('Muller;Jérôme');
  });
});

describe('readImportFile', () => {
  it('returns the decoded text with the file name', async () => {
    const file = new File([WINDOWS_1252_BYTES], 'export.csv');

    expect(await readImportFile(file)).toEqual({ fileName: 'export.csv', text: 'Muller;Jérôme' });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildExportFileName, downloadFile } from './file-download.helper';

describe('buildExportFileName', () => {
  it('builds a safe file name without accents or forbidden characters', () => {
    expect(buildExportFileName('Seniors M', 'pdf')).toBe('classement-seniors-m.pdf');
    expect(buildExportFileName('Élite / Dames: "A"?', 'csv')).toBe('classement-elite-dames-a.csv');
  });

  it('falls back to a generic name', () => {
    expect(buildExportFileName('???', 'csv')).toBe('classement-tableau.csv');
  });
});

describe('downloadFile', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('downloads the content through a temporary link and releases the object URL', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:fake');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clicked: { download: string; href: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({ download: this.download, href: this.href });
    });

    downloadFile('a;b', 'text/csv', 'classement-x.csv');

    expect(clicked).toEqual([{ download: 'classement-x.csv', href: 'blob:fake' }]);
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });
});

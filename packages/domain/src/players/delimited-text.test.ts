import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from './delimited-text';

function cellsOf(text: string): string[][] {
  return parseDelimitedText(text).records.map((record) => [...record.cells]);
}

describe('parseDelimitedText', () => {
  it('reads comma-separated records and detects the comma', () => {
    const table = parseDelimitedText('Nom,Prénom\nDupont,Jean');

    expect(table.delimiter).toBe(',');
    expect(cellsOf('Nom,Prénom\nDupont,Jean')).toEqual([
      ['Nom', 'Prénom'],
      ['Dupont', 'Jean'],
    ]);
  });

  it('detects the semicolon and the tabulation', () => {
    expect(parseDelimitedText('a;b;c\n1;2;3').delimiter).toBe(';');
    expect(parseDelimitedText('a\tb\tc\n1\t2\t3').delimiter).toBe('\t');
    expect(cellsOf('Dupont\tJean\t1200')).toEqual([['Dupont', 'Jean', '1200']]);
  });

  it('prefers the semicolon over the comma on equal cell counts', () => {
    expect(parseDelimitedText('a;b\nc;d').delimiter).toBe(';');
    expect(parseDelimitedText('a,b;c\nd,e;f').delimiter).toBe(';');
  });

  it('prefers the delimiter that splits into the most cells consistently', () => {
    const table = parseDelimitedText('Dupont;Jean;1200;Open,Loisirs\nMartin;Léa;650;Open,Dames');

    expect(table.delimiter).toBe(';');
    expect(table.records[0]?.cells).toEqual(['Dupont', 'Jean', '1200', 'Open,Loisirs']);
  });

  it('ignores delimiters inside quotes when detecting', () => {
    expect(parseDelimitedText('"a;b;c";d\n"e;f;g";h').delimiter).toBe(';');
    expect(cellsOf('"a;b;c";d')).toEqual([['a;b;c', 'd']]);
  });

  it('falls back to the semicolon when no delimiter is consistent', () => {
    expect(parseDelimitedText('Dupont').delimiter).toBe(';');
    expect(parseDelimitedText('a,b\nc,d,e').delimiter).toBe(';');
    expect(parseDelimitedText('').records).toEqual([]);
  });

  it('keeps commas, doubled quotes and line breaks inside quoted cells', () => {
    const text = 'Nom,Tableau\n"Dupont, Jean","Open ""A""\nLoisir"\nMartin,Dames';

    expect(cellsOf(text)).toEqual([
      ['Nom', 'Tableau'],
      ['Dupont, Jean', 'Open "A"\nLoisir'],
      ['Martin', 'Dames'],
    ]);
  });

  it('numbers records by the physical line where they start', () => {
    const table = parseDelimitedText('a,b\r\n"x\r\ny",z\r\n\r\n\rc,d');

    expect(table.records.map((record) => record.lineNumber)).toEqual([1, 2, 6]);
  });

  it('accepts CRLF, CR and LF line breaks and removes the byte order mark', () => {
    expect(cellsOf('\uFEFFa,b\r\nc,d\re,f\ng,h')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
      ['g', 'h'],
    ]);
  });

  it('skips empty physical lines but keeps a record of empty cells', () => {
    expect(cellsOf('a,b,c\n\n,,\n')).toEqual([
      ['a', 'b', 'c'],
      ['', '', ''],
    ]);
  });

  it('does not trim cells and treats a quote inside a cell as a literal', () => {
    expect(cellsOf(' a ,5" b')).toEqual([[' a ', '5" b']]);
  });

  it('ends an unterminated quoted cell at the end of the text', () => {
    expect(cellsOf('a,"b\nc')).toEqual([['a', 'b\nc']]);
  });

  it('reads every record even when there are more than the detection sample', () => {
    const text = Array.from({ length: 25 }, (_, index) => `n${index},p${index}`).join('\n');

    expect(parseDelimitedText(text).records).toHaveLength(25);
  });
});
